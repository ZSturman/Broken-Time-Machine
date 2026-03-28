import json
import os
import math
import pygame

from entities.player import Player
from entities.creature import Creature
from entities.npc import NPC
from entities.pickup import Pickup
from entities.bubble import Bubble
from levels.tilemap import Tilemap, TILE_SIZE


class BaseLevel:
    def __init__(self, level_data, assets, collection, skills):
        self.name = level_data["name"]
        self.biome = level_data.get("biome", "archean")
        self.bg_color = tuple(level_data.get("bg_color", [20, 10, 10]))

        grid = level_data["grid"]
        rift_targets = level_data.get("rift_targets", {})
        self.tilemap = Tilemap(grid, self.biome, rift_targets)

        self.width = self.tilemap.width
        self.height = self.tilemap.height

        spawn = level_data.get("player_spawn", [2, 2])
        self.player = Player(spawn[0] * TILE_SIZE, spawn[1] * TILE_SIZE)

        self.creatures = []
        for cd in level_data.get("creatures", []):
            c = Creature(cd["x"] * TILE_SIZE, cd["y"] * TILE_SIZE, cd)
            self.creatures.append(c)

        self.npcs = []
        for nd in level_data.get("npcs", []):
            n = NPC(nd["x"] * TILE_SIZE, nd["y"] * TILE_SIZE, nd)
            self.npcs.append(n)

        self.pickups = []
        for pd in level_data.get("pickups", []):
            p = Pickup(pd["x"] * TILE_SIZE, pd["y"] * TILE_SIZE, pd)
            self.pickups.append(p)

        self.bubbles = []
        self.assets = assets
        self.collection = collection
        self.skills = skills

        # Level-specific state
        self.lava_rising = False
        self.lava_current_row = self.tilemap.rows
        self.lava_speed = level_data.get("lava_speed", 0)
        self.lava_timer = 0
        self.level_timer = level_data.get("timer", 0)
        self.has_timer = self.level_timer > 0
        self.completed = False

        self.period_display = level_data.get("period_display", self.name)
        self.creature_target = level_data.get("creature_target", 0)

    def update(self, dt, input_handler, camera, particles, collection, skills):
        if not self.player.alive:
            self.player.respawn()
            self.lava_rising = False
            self.lava_current_row = self.tilemap.rows
            return None

        # Timer
        if self.has_timer and self.lava_rising:
            self.level_timer -= dt
            if self.level_timer <= 0:
                self.player.take_damage(self.player.max_health)
                return None

        # Rising lava
        if self.lava_rising and self.lava_speed > 0:
            self.lava_timer += dt
            if self.lava_timer >= 1.0 / self.lava_speed:
                self.lava_timer = 0
                self.lava_current_row -= 1
                if self.lava_current_row >= 0:
                    self.tilemap.apply_rising_lava(self.lava_current_row)
                    camera.shake(6)

        # Player update
        self.player.update(dt, input_handler, self.tilemap, camera)

        # Shooting
        if input_handler.shoot() and self.player.has_gun and self.player.alive:
            mx, my = input_handler.get_mouse_world_pos(camera)
            b = Bubble(self.player.rect.centerx + self.player.facing * 15,
                       self.player.rect.centery,
                       mx, my,
                       self.skills.get_weapon_level())
            self.bubbles.append(b)

        # Bubbles
        for bubble in self.bubbles[:]:
            bubble.update(dt, self.tilemap)
            if not bubble.alive:
                if bubble.popped:
                    particles.emit(bubble.x, bubble.y, "bubble_pop")
                if bubble.captured_creature:
                    creature = bubble.captured_creature
                    collection.add(creature.name, creature.period)
                    particles.emit(creature.rect.centerx, creature.rect.centery, "capture")
                self.bubbles.remove(bubble)
                continue

            # Bubble vs creature
            if not bubble.capturing and not bubble.floating:
                for creature in self.creatures:
                    if creature.state not in ("captured", "dead") and bubble.rect.colliderect(creature.rect):
                        success = bubble.try_capture(creature, self.skills.get_weapon_level())
                        if not success:
                            camera.shake(8)
                            particles.emit(bubble.x, bubble.y, "bubble_pop")
                        break

        # Creatures
        for creature in self.creatures:
            creature.update(dt, self.tilemap, self.player.rect)
            # Creature damages player on contact
            if creature.state not in ("captured", "dead") and creature.rect.colliderect(self.player.rect):
                if creature.state == "aggro":
                    self.player.take_damage(1)
                    if self.player.invuln_timer <= 0.05:
                        camera.shake(5)

        # Melee
        if self.player.melee_active:
            melee_rect = self.player.get_melee_rect()
            for creature in self.creatures:
                if creature.state not in ("captured", "dead") and melee_rect.colliderect(creature.rect):
                    kb = 1 if self.player.facing > 0 else -1
                    creature.take_hit(kb)
                    particles.emit(creature.rect.centerx, creature.rect.centery, "hit")
            # Break tiles
            col_start = melee_rect.left // TILE_SIZE
            col_end = melee_rect.right // TILE_SIZE
            row_start = melee_rect.top // TILE_SIZE
            row_end = melee_rect.bottom // TILE_SIZE
            for r in range(row_start, row_end + 1):
                for c in range(col_start, col_end + 1):
                    if self.tilemap.break_tile(c, r):
                        particles.emit(c * TILE_SIZE + TILE_SIZE // 2,
                                        r * TILE_SIZE + TILE_SIZE // 2, "break")

        # NPCs
        result = None
        for npc in self.npcs:
            npc.update(self.player.rect)
            if input_handler.interact() and npc.can_interact(self.player.rect):
                dialogue = npc.get_dialogue()
                callback = None
                if npc.action == "skill_tree":
                    return {"skill_tree": True}
                return {"dialogue": dialogue, "callback": callback}

        # Pickups
        for pickup in self.pickups:
            pickup.update(dt)
            if pickup.check_collect(self.player.rect):
                result = self._handle_pickup(pickup, particles, camera)
                if result:
                    return result

        # Checkpoint
        if self.tilemap.get_checkpoint_at(self.player.rect):
            self.player.set_checkpoint(self.player.rect.x, self.player.rect.y)

        # Rift
        rift_target = self.tilemap.get_rift_at(self.player.rect)
        if rift_target and input_handler.move_up():
            return {"transition": rift_target}

        return result

    def _handle_pickup(self, pickup, particles, camera):
        particles.emit(pickup.rect.centerx, pickup.rect.centery, "capture")
        if pickup.name == "bubble_gun":
            self.player.has_gun = True
            return {"dialogue": ["You found the Bubble Gun! Left-click to shoot bubbles at creatures."]}
        elif pickup.name == "time_machine_piece":
            self.lava_rising = True
            self.lava_speed = 1.5
            self.level_timer = 25.0
            self.has_timer = True
            camera.shake(15)
            return {"dialogue": [
                "You found a Time Machine piece!",
                "The ground is shaking... LAVA IS RISING!",
                "Get to the rift portal at the top! NOW!"
            ]}
        elif pickup.name == "time_machine_piece_cambrian":
            return {"dialogue": [
                "Another Time Machine piece recovered!",
                "Head back through the rift to return to the lab."
            ]}
        return None

    def draw(self, renderer, camera, assets):
        renderer.clear(self.bg_color)

        # Background layers
        self._draw_background(renderer, camera)

        self.tilemap.draw(renderer, camera, assets)

        for pickup in self.pickups:
            pickup.draw(renderer, camera, assets)

        for npc in self.npcs:
            npc.draw(renderer, camera, assets)

        for creature in self.creatures:
            creature.draw(renderer, camera, assets)

        self.player.draw(renderer, camera, assets)

        for bubble in self.bubbles:
            bubble.draw(renderer, camera, assets)

        # Timer display
        if self.has_timer and self.lava_rising:
            t = max(0, self.level_timer)
            color = (255, 60, 60) if t < 10 else (255, 200, 100)
            renderer.draw_text(f"ESCAPE: {t:.1f}s", renderer.width // 2, 10,
                               color, size=28, center=True)

    def _draw_background(self, renderer, camera):
        # Parallax background decorations
        if self.biome == "archean":
            # Volcanic mountains in background
            for i in range(8):
                bx = i * 250 - int(camera.x * 0.3) % 250
                by = renderer.height - 200
                color = (50 + i * 5, 30 + i * 3, 20 + i * 2)
                pts = [(bx, by + 200), (bx + 60, by), (bx + 120, by + 50), (bx + 180, by + 200)]
                pygame.draw.polygon(renderer.screen, color, pts)
        elif self.biome == "lab":
            # Steampunk pipes
            for i in range(6):
                px = i * 300 - int(camera.x * 0.1) % 300
                color = (70, 60, 55)
                pygame.draw.rect(renderer.screen, color, (px, 50, 20, renderer.height))
                pygame.draw.circle(renderer.screen, (90, 80, 70), (px + 10, 100 + i * 80), 15)
        elif self.biome == "cambrian":
            # Underwater kelp/particles
            import math
            for i in range(12):
                kx = i * 150 - int(camera.x * 0.2) % 150
                t = pygame.time.get_ticks() * 0.001
                for j in range(5):
                    ky = renderer.height - 50 - j * 30
                    sway = math.sin(t + i * 0.5 + j * 0.3) * (8 + j * 2)
                    color = (20, 80 + j * 15, 40 + j * 10)
                    pygame.draw.line(renderer.screen, color,
                                     (kx + sway, ky), (kx + sway * 0.5, ky + 30), 3)


class LevelManager:
    def __init__(self, assets, collection, skills):
        self.assets = assets
        self.collection = collection
        self.skills = skills
        self.current_level = None
        self.current_level_name = None
        self.levels_completed = set()
        self._level_data_cache = {}

    def load_level(self, level_name):
        data = self._get_level_data(level_name)
        self.current_level = BaseLevel(data, self.assets, self.collection, self.skills)
        self.current_level_name = level_name

        # Transfer gun state
        if level_name != "archean":
            self.current_level.player.has_gun = True

    def _get_level_data(self, level_name):
        if level_name in self._level_data_cache:
            return self._level_data_cache[level_name]

        data_dir = os.path.join(os.path.dirname(os.path.dirname(__file__)), "data", "levels")
        filepath = os.path.join(data_dir, f"{level_name}.json")

        with open(filepath, "r") as f:
            data = json.load(f)

        self._level_data_cache[level_name] = data
        return data

    def complete_level(self, level_name=None):
        name = level_name or self.current_level_name
        if name:
            self.levels_completed.add(name)

    def is_completed(self, level_name):
        return level_name in self.levels_completed
