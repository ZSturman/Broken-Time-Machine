import pygame
import sys
from enum import Enum, auto

from engine.camera import Camera
from engine.input_handler import InputHandler
from engine.asset_manager import AssetManager
from engine.renderer import Renderer
from systems.menu import MenuSystem
from systems.hud import HUD
from systems.collection import CollectionSystem
from systems.skills import SkillSystem
from systems.particles import ParticleSystem
from levels.level_manager import LevelManager


class GameState(Enum):
    MENU = auto()
    PLAYING = auto()
    PAUSED = auto()
    DIALOGUE = auto()
    INVENTORY = auto()
    SKILL_TREE = auto()
    GAME_OVER = auto()
    LEVEL_TRANSITION = auto()


class Game:
    def __init__(self, screen, clock, fps):
        self.screen = screen
        self.clock = clock
        self.fps = fps
        self.running = True
        self.state = GameState.MENU
        self.prev_state = GameState.MENU

        self.renderer = Renderer(screen)
        self.input = InputHandler()
        self.assets = AssetManager()
        self.camera = Camera(screen.get_width(), screen.get_height())
        self.particles = ParticleSystem()
        self.collection = CollectionSystem()
        self.skills = SkillSystem()
        self.hud = HUD(self.renderer, self.collection, self.skills)
        self.menu = MenuSystem(self.renderer)
        self.level_manager = LevelManager(self.assets, self.collection, self.skills)

        self.transition_timer = 0
        self.transition_target = None
        self.dialogue_queue = []
        self.dialogue_current = None
        self.dialogue_callback = None

    def run(self):
        while self.running:
            dt = self.clock.tick(self.fps) / 1000.0
            dt = min(dt, 0.05)
            events = pygame.event.get()
            self.input.update(events)

            if self.input.quit_requested:
                self.running = False
                continue

            if self.state == GameState.MENU:
                self._update_menu()
            elif self.state == GameState.PLAYING:
                self._update_playing(dt)
            elif self.state == GameState.PAUSED:
                self._update_paused()
            elif self.state == GameState.DIALOGUE:
                self._update_dialogue()
            elif self.state == GameState.INVENTORY:
                self._update_inventory()
            elif self.state == GameState.SKILL_TREE:
                self._update_skill_tree()
            elif self.state == GameState.GAME_OVER:
                self._update_game_over()
            elif self.state == GameState.LEVEL_TRANSITION:
                self._update_transition(dt)

            pygame.display.flip()

    def _update_menu(self):
        result = self.menu.update_main_menu(self.input)
        if result == "start":
            self.level_manager.load_level("archean")
            level = self.level_manager.current_level
            self.camera.set_level_bounds(level.width, level.height)
            self.camera.snap_to(level.player.rect)
            self.state = GameState.PLAYING
        elif result == "quit":
            self.running = False
        self.menu.draw_main_menu()

    def _update_playing(self, dt):
        level = self.level_manager.current_level
        if not level:
            return

        if self.input.pause():
            self.prev_state = GameState.PLAYING
            self.state = GameState.PAUSED
            return

        if self.input.inventory():
            self.prev_state = GameState.PLAYING
            self.state = GameState.INVENTORY
            return

        result = level.update(dt, self.input, self.camera, self.particles, self.collection, self.skills)

        if result:
            if result.get("dialogue"):
                self.start_dialogue(result["dialogue"], result.get("callback"))
                return
            if result.get("transition"):
                self.start_transition(result["transition"])
                return
            if result.get("skill_tree"):
                self.prev_state = GameState.PLAYING
                self.state = GameState.SKILL_TREE
                return
            if result.get("game_over"):
                self.state = GameState.GAME_OVER
                return

        self.camera.follow(level.player.rect)
        self.camera.update()
        self.particles.update(dt)

        level.draw(self.renderer, self.camera, self.assets)
        self.particles.draw(self.renderer, self.camera)
        self.hud.draw(level)

    def _update_paused(self):
        result = self.menu.update_pause_menu(self.input)
        if result == "resume" or self.input.pause():
            self.state = self.prev_state
        elif result == "quit":
            self.state = GameState.MENU
        level = self.level_manager.current_level
        if level:
            level.draw(self.renderer, self.camera, self.assets)
        self.menu.draw_pause_menu()

    def _update_dialogue(self):
        if self.input.interact() or self.input.is_pressed(pygame.K_RETURN) or self.input.shoot():
            if self.dialogue_queue:
                self.dialogue_current = self.dialogue_queue.pop(0)
            else:
                self.state = GameState.PLAYING
                if self.dialogue_callback:
                    self.dialogue_callback()
                    self.dialogue_callback = None
                return

        level = self.level_manager.current_level
        if level:
            level.draw(self.renderer, self.camera, self.assets)
            self.hud.draw(level)

        if self.dialogue_current:
            self.renderer.draw_text_box(
                self.dialogue_current,
                40, self.renderer.height - 160,
                self.renderer.width - 80,
                size=22,
                padding=16,
            )
            self.renderer.draw_text("[E / Click to continue]",
                                    self.renderer.width // 2, self.renderer.height - 30,
                                    (180, 180, 180), size=16, center=True)

    def _update_inventory(self):
        if self.input.inventory() or self.input.pause():
            self.state = self.prev_state
            return

        level = self.level_manager.current_level
        if level:
            level.draw(self.renderer, self.camera, self.assets)

        self._draw_inventory_screen()

    def _update_skill_tree(self):
        if self.input.pause():
            self.state = GameState.PLAYING
            return

        self.skills.update_skill_tree_ui(self.input)

        # Upgrade on E key or Enter
        if self.input.interact() or self.input.is_pressed(pygame.K_RETURN):
            key = self.skills._skill_keys[self.skills.selected_index]
            self.skills.upgrade(key, self.collection)

        level = self.level_manager.current_level
        if level:
            level.draw(self.renderer, self.camera, self.assets)
        self.skills.draw_skill_tree(self.renderer)

    def _update_game_over(self):
        self.renderer.clear((40, 0, 0))
        self.renderer.draw_text("GAME OVER", self.renderer.width // 2, self.renderer.height // 2 - 40,
                                (255, 60, 60), size=64, center=True)
        self.renderer.draw_text("Press ENTER to return to menu",
                                self.renderer.width // 2, self.renderer.height // 2 + 40,
                                (200, 200, 200), size=24, center=True)
        if self.input.is_pressed(pygame.K_RETURN):
            self.state = GameState.MENU

    def _update_transition(self, dt):
        self.transition_timer -= dt
        alpha = int(255 * max(0, self.transition_timer / 1.0))
        overlay = pygame.Surface((self.renderer.width, self.renderer.height))
        overlay.fill((0, 0, 0))

        if self.transition_timer <= 0.5 and self.transition_target:
            self.level_manager.load_level(self.transition_target)
            level = self.level_manager.current_level
            self.camera.set_level_bounds(level.width, level.height)
            self.camera.snap_to(level.player.rect)
            self.transition_target = None

        level = self.level_manager.current_level
        if level:
            level.draw(self.renderer, self.camera, self.assets)

        if self.transition_timer > 0.5:
            overlay.set_alpha(int(255 * (1.0 - (self.transition_timer - 0.5) / 0.5)))
        else:
            overlay.set_alpha(int(255 * (self.transition_timer / 0.5)))
        self.screen.blit(overlay, (0, 0))

        if self.transition_timer <= 0:
            self.state = GameState.PLAYING

    def start_dialogue(self, lines, callback=None):
        self.dialogue_queue = list(lines[1:]) if len(lines) > 1 else []
        self.dialogue_current = lines[0] if lines else None
        self.dialogue_callback = callback
        self.state = GameState.DIALOGUE

    def start_transition(self, target_level):
        self.transition_target = target_level
        self.transition_timer = 1.0
        self.state = GameState.LEVEL_TRANSITION

    def _draw_inventory_screen(self):
        overlay = pygame.Surface((self.renderer.width, self.renderer.height), pygame.SRCALPHA)
        overlay.fill((0, 0, 0, 180))
        self.screen.blit(overlay, (0, 0))

        self.renderer.draw_text("COLLECTION", self.renderer.width // 2, 40,
                                (255, 220, 100), size=40, center=True)

        creatures = self.collection.get_all()
        if not creatures:
            self.renderer.draw_text("No creatures collected yet.",
                                    self.renderer.width // 2, self.renderer.height // 2,
                                    (180, 180, 180), size=24, center=True)
        else:
            y = 100
            by_period = {}
            for c in creatures:
                period = c.get("period", "Unknown")
                by_period.setdefault(period, []).append(c)

            for period, clist in by_period.items():
                self.renderer.draw_text(f"-- {period} --", self.renderer.width // 2, y,
                                        (200, 200, 255), size=22, center=True)
                y += 30
                for c in clist:
                    self.renderer.draw_text(f"  {c['name']}", self.renderer.width // 2, y,
                                            (220, 220, 220), size=18, center=True)
                    y += 24
                y += 10

        self.renderer.draw_text("[TAB to close]", self.renderer.width // 2, self.renderer.height - 40,
                                (150, 150, 150), size=16, center=True)
