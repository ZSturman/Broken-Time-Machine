import pygame


class MenuSystem:
    def __init__(self, renderer):
        self.renderer = renderer
        self.main_selected = 0
        self.pause_selected = 0
        self.title_timer = 0

    def update_main_menu(self, input_handler):
        self.title_timer += 1
        if input_handler.is_pressed(pygame.K_DOWN) or input_handler.is_pressed(pygame.K_s):
            self.main_selected = (self.main_selected + 1) % 2
        if input_handler.is_pressed(pygame.K_UP) or input_handler.is_pressed(pygame.K_w):
            self.main_selected = (self.main_selected - 1) % 2
        if input_handler.is_pressed(pygame.K_RETURN) or input_handler.is_pressed(pygame.K_SPACE):
            return "start" if self.main_selected == 0 else "quit"
        return None

    def draw_main_menu(self):
        self.renderer.clear((15, 10, 25))

        # Animated background
        import math
        t = self.title_timer * 0.02
        for i in range(20):
            x = int((i * 80 + t * 40) % (self.renderer.width + 100)) - 50
            y = int(200 + math.sin(t + i * 0.5) * 100)
            size = 3 + int(math.sin(t * 0.5 + i) * 2)
            alpha = 40 + int(math.sin(t + i * 0.3) * 30)
            color = (80 + i * 3, 40, 120 + i * 5)
            pygame.draw.circle(self.renderer.screen, color, (x, y), size)

        # Title
        self.renderer.draw_text("BROKEN", self.renderer.width // 2, 160,
                                (200, 80, 60), size=72, center=True)
        self.renderer.draw_text("TIME MACHINE", self.renderer.width // 2, 240,
                                (100, 180, 220), size=56, center=True)

        # Subtitle
        self.renderer.draw_text("A Creature Collection Adventure Through Time",
                                self.renderer.width // 2, 310,
                                (140, 140, 160), size=18, center=True)

        # Menu items
        items = ["Start Game", "Quit"]
        for i, item in enumerate(items):
            color = (255, 255, 100) if i == self.main_selected else (180, 180, 180)
            prefix = "> " if i == self.main_selected else "  "
            self.renderer.draw_text(f"{prefix}{item}", self.renderer.width // 2, 400 + i * 50,
                                    color, size=30, center=True)

        # Controls hint
        self.renderer.draw_text("WASD/Arrows: Move  |  Space: Jump  |  Shift: Dash  |  LClick: Shoot  |  E: Interact",
                                self.renderer.width // 2, self.renderer.height - 60,
                                (100, 100, 120), size=14, center=True)
        self.renderer.draw_text("F: Melee  |  TAB: Inventory  |  ESC: Pause",
                                self.renderer.width // 2, self.renderer.height - 38,
                                (100, 100, 120), size=14, center=True)

    def update_pause_menu(self, input_handler):
        if input_handler.is_pressed(pygame.K_DOWN) or input_handler.is_pressed(pygame.K_s):
            self.pause_selected = (self.pause_selected + 1) % 2
        if input_handler.is_pressed(pygame.K_UP) or input_handler.is_pressed(pygame.K_w):
            self.pause_selected = (self.pause_selected - 1) % 2
        if input_handler.is_pressed(pygame.K_RETURN) or input_handler.is_pressed(pygame.K_SPACE):
            return "resume" if self.pause_selected == 0 else "quit"
        return None

    def draw_pause_menu(self):
        overlay = pygame.Surface((self.renderer.width, self.renderer.height), pygame.SRCALPHA)
        overlay.fill((0, 0, 0, 160))
        self.renderer.screen.blit(overlay, (0, 0))

        self.renderer.draw_text("PAUSED", self.renderer.width // 2, 250,
                                (255, 255, 255), size=48, center=True)

        items = ["Resume", "Quit to Menu"]
        for i, item in enumerate(items):
            color = (255, 255, 100) if i == self.pause_selected else (180, 180, 180)
            prefix = "> " if i == self.pause_selected else "  "
            self.renderer.draw_text(f"{prefix}{item}", self.renderer.width // 2, 340 + i * 45,
                                    color, size=28, center=True)
