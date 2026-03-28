import pygame


class HUD:
    def __init__(self, renderer, collection, skills):
        self.renderer = renderer
        self.collection = collection
        self.skills = skills

    def draw(self, level):
        player = level.player
        self._draw_health(player)

        if player.swimming:
            self._draw_air(player)

        self._draw_period(level)
        self._draw_creature_count(level)

        if self.collection.get_research_points() > 0:
            self._draw_research_points()

        if player.has_gun:
            self._draw_weapon_level()

    def _draw_health(self, player):
        x = 16
        y = 16
        for i in range(player.max_health):
            color = (220, 40, 40) if i < player.health else (60, 30, 30)
            pygame.draw.rect(self.renderer.screen, color, (x + i * 28, y, 22, 22))
            pygame.draw.rect(self.renderer.screen, (200, 200, 200), (x + i * 28, y, 22, 22), 1)

    def _draw_air(self, player):
        x = 16
        y = 44
        ratio = player.air / player.air_max
        color = (60, 160, 220) if ratio > 0.3 else (220, 60, 60)
        self.renderer.draw_bar(x, y, 120, 14, ratio, color)
        self.renderer.draw_text("AIR", x + 125, y - 2, (120, 180, 220), size=14)

    def _draw_period(self, level):
        self.renderer.draw_text(level.period_display, self.renderer.width // 2, 8,
                                (180, 180, 220), size=18, center=True)

    def _draw_creature_count(self, level):
        captured = sum(1 for c in level.creatures if c.state == "captured")
        total = len(level.creatures)
        if total > 0:
            text = f"Creatures: {captured}/{total}"
            font = pygame.font.SysFont("monospace", 18)
            w = font.size(text)[0]
            self.renderer.draw_text(text, self.renderer.width - w - 16, 16,
                                    (200, 220, 160), size=18)

    def _draw_research_points(self):
        pts = self.collection.get_research_points()
        self.renderer.draw_text(f"RP: {pts}", self.renderer.width - 100, 40,
                                (255, 220, 100), size=16)

    def _draw_weapon_level(self):
        level = self.skills.get_weapon_level()
        self.renderer.draw_text(f"Gun Lv.{level}", 16, 66, (120, 180, 220), size=14)
