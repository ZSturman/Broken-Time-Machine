import pygame


class SkillSystem:
    UPGRADE_COST = 3  # research points per upgrade

    def __init__(self):
        self.skills = {
            "weapon": {"level": 1, "max": 3, "name": "Bubble Strength",
                       "desc": ["Capture small creatures", "Capture medium creatures", "Capture all creatures"]},
            "speed": {"level": 0, "max": 3, "name": "Movement Speed",
                      "desc": ["Base speed", "+20% run speed", "+40% run speed", "+60% run speed"]},
            "dash": {"level": 0, "max": 2, "name": "Dash Power",
                     "desc": ["Base dash", "Faster dash", "Double dash range"]},
            "air": {"level": 0, "max": 3, "name": "Oxygen Supply",
                    "desc": ["5s air supply", "8s air supply", "12s air supply", "20s air supply"]},
            "health": {"level": 0, "max": 2, "name": "Vitality",
                       "desc": ["3 hearts", "4 hearts", "5 hearts"]},
        }
        self.selected_index = 0
        self._skill_keys = list(self.skills.keys())

    def get_weapon_level(self):
        return self.skills["weapon"]["level"]

    def get_speed_bonus(self):
        return 1.0 + self.skills["speed"]["level"] * 0.2

    def get_air_max(self):
        return [5.0, 8.0, 12.0, 20.0][self.skills["air"]["level"]]

    def get_max_health(self):
        return 3 + self.skills["health"]["level"]

    def get_dash_mult(self):
        return 1.0 + self.skills["dash"]["level"] * 0.5

    def can_upgrade(self, skill_key, research_points):
        skill = self.skills.get(skill_key)
        if not skill:
            return False
        return skill["level"] < skill["max"] and research_points >= self.UPGRADE_COST

    def upgrade(self, skill_key, collection):
        if self.can_upgrade(skill_key, collection.get_research_points()):
            collection.spend_points(self.UPGRADE_COST)
            self.skills[skill_key]["level"] += 1
            return True
        return False

    def update_skill_tree_ui(self, input_handler):
        if input_handler.move_up() or input_handler.is_pressed(pygame.K_UP):
            self.selected_index = max(0, self.selected_index - 1)
        if input_handler.move_down() or input_handler.is_pressed(pygame.K_DOWN):
            self.selected_index = min(len(self._skill_keys) - 1, self.selected_index + 1)
        return None

    def draw_skill_tree(self, renderer):
        overlay = pygame.Surface((renderer.width, renderer.height), pygame.SRCALPHA)
        overlay.fill((0, 0, 0, 200))
        renderer.screen.blit(overlay, (0, 0))

        renderer.draw_text("UPGRADE STATION", renderer.width // 2, 40,
                           (255, 200, 100), size=36, center=True)
        renderer.draw_text("[UP/DOWN to select, E to upgrade, ESC to close]",
                           renderer.width // 2, 80,
                           (150, 150, 150), size=16, center=True)

        y = 130
        for i, key in enumerate(self._skill_keys):
            skill = self.skills[key]
            selected = i == self.selected_index
            color = (255, 255, 100) if selected else (200, 200, 200)
            bg_color = (60, 50, 30) if selected else (30, 30, 40)

            # Background bar
            bar_rect = pygame.Rect(renderer.width // 2 - 250, y - 5, 500, 55)
            bg_surf = pygame.Surface((500, 55), pygame.SRCALPHA)
            bg_surf.fill((*bg_color, 180) if not selected else (*bg_color, 220))
            renderer.screen.blit(bg_surf, (bar_rect.x, bar_rect.y))
            pygame.draw.rect(renderer.screen, color, bar_rect, 1 if not selected else 2)

            renderer.draw_text(skill["name"], renderer.width // 2 - 240, y,
                               color, size=22)

            # Level pips
            for j in range(skill["max"]):
                pip_x = renderer.width // 2 + 50 + j * 30
                pip_color = (100, 220, 100) if j < skill["level"] else (60, 60, 60)
                pygame.draw.rect(renderer.screen, pip_color, (pip_x, y + 5, 20, 20))
                pygame.draw.rect(renderer.screen, (180, 180, 180), (pip_x, y + 5, 20, 20), 1)

            # Description
            desc_idx = min(skill["level"], len(skill["desc"]) - 1)
            renderer.draw_text(skill["desc"][desc_idx], renderer.width // 2 - 240, y + 30,
                               (150, 150, 180), size=14)

            y += 65

    def to_dict(self):
        return {k: v["level"] for k, v in self.skills.items()}

    def from_dict(self, data):
        for k, level in data.items():
            if k in self.skills:
                self.skills[k]["level"] = level
