import pygame
import math
import random


class Creature:
    def __init__(self, x, y, data):
        self.name = data["name"]
        self.width = data.get("width", 32)
        self.height = data.get("height", 24)
        self.color = tuple(data.get("color", [100, 180, 100]))
        self.period = data.get("period", "Unknown")
        self.capture_difficulty = data.get("capture_difficulty", 1)
        self.speed = data.get("speed", 60)
        self.features = data.get("features", {})
        self.aquatic = data.get("aquatic", False)

        self.rect = pygame.Rect(x, y, self.width, self.height)
        self.vx = self.speed * random.choice([-1, 1])
        self.vy = 0

        self.state = "patrol"  # patrol, idle, aggro, captured, dead
        self.facing = 1 if self.vx > 0 else -1

        self.patrol_timer = random.uniform(2.0, 5.0)
        self.idle_timer = 0
        self.aggro_timer = 0
        self.aggro_target = None
        self.flash_timer = 0

        self.gravity = 600.0
        self.on_ground = False

    def update(self, dt, tilemap, player_rect=None):
        if self.state == "captured" or self.state == "dead":
            return

        self.flash_timer = max(0, self.flash_timer - dt)

        if self.state == "aggro":
            self._update_aggro(dt, player_rect)
        elif self.state == "patrol":
            self._update_patrol(dt)
        elif self.state == "idle":
            self.idle_timer -= dt
            if self.idle_timer <= 0:
                self.state = "patrol"
                self.vx = self.speed * random.choice([-1, 1])
                self.patrol_timer = random.uniform(2.0, 5.0)

        # Physics
        if self.aquatic:
            self.vy *= 0.9
            self.vy += math.sin(pygame.time.get_ticks() * 0.002 + hash(self.name)) * 20 * dt
        else:
            self.vy += self.gravity * dt
            self.vy = min(self.vy, 600)

        self.rect.x += int(self.vx * dt)
        collisions = tilemap.get_collisions(self.rect)
        for tile_rect, tile_type in collisions:
            if tile_type in ("solid", "breakable"):
                if self.vx > 0:
                    self.rect.right = tile_rect.left
                    self.vx = -self.speed
                elif self.vx < 0:
                    self.rect.left = tile_rect.right
                    self.vx = self.speed
                self.facing = 1 if self.vx > 0 else -1

        self.rect.y += int(self.vy * dt)
        self.on_ground = False
        collisions = tilemap.get_collisions(self.rect)
        for tile_rect, tile_type in collisions:
            if tile_type in ("solid", "platform", "breakable"):
                if self.vy > 0:
                    self.rect.bottom = tile_rect.top
                    self.vy = 0
                    self.on_ground = True
                elif self.vy < 0 and tile_type == "solid":
                    self.rect.top = tile_rect.bottom
                    self.vy = 0

        self.facing = 1 if self.vx > 0 else -1

    def _update_patrol(self, dt):
        self.patrol_timer -= dt
        if self.patrol_timer <= 0:
            self.state = "idle"
            self.vx = 0
            self.idle_timer = random.uniform(1.0, 3.0)

    def _update_aggro(self, dt, player_rect):
        self.aggro_timer -= dt
        if self.aggro_timer <= 0:
            self.state = "patrol"
            self.vx = self.speed * random.choice([-1, 1])
            self.patrol_timer = random.uniform(2.0, 5.0)
            return

        if player_rect:
            dx = player_rect.centerx - self.rect.centerx
            chase_speed = self.speed * 2.0
            if dx > 0:
                self.vx = chase_speed
            else:
                self.vx = -chase_speed

    def become_aggro(self, duration=3.0):
        self.state = "aggro"
        self.aggro_timer = duration
        self.flash_timer = 0.5

    def take_hit(self, knockback_dir=1):
        self.vx = knockback_dir * 200
        self.vy = -150
        self.become_aggro(2.0)

    def draw(self, renderer, camera, assets):
        if self.state == "captured" or self.state == "dead":
            return

        color = self.color
        if self.flash_timer > 0:
            color = (255, 60, 60)
        elif self.state == "aggro":
            # Pulsing red tint
            t = math.sin(pygame.time.get_ticks() * 0.01) * 0.3 + 0.7
            color = (min(255, int(color[0] * t + 200 * (1 - t))),
                     int(color[1] * t),
                     int(color[2] * t))

        sprite = assets.creature_sprite(self.name, self.width, self.height, color, self.features)
        if self.facing < 0:
            sprite = pygame.transform.flip(sprite, True, False)
        pos = camera.apply_pos(self.rect.x, self.rect.y)
        renderer.screen.blit(sprite, pos)

        # Aggro indicator
        if self.state == "aggro":
            ex_pos = camera.apply_pos(self.rect.centerx - 4, self.rect.top - 16)
            font = pygame.font.SysFont("monospace", 16, bold=True)
            s = font.render("!", True, (255, 50, 50))
            renderer.screen.blit(s, ex_pos)
