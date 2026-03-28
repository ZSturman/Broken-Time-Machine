import pygame
import math


class AssetManager:
    """Generates and caches all placeholder sprites programmatically."""

    def __init__(self):
        self._cache = {}

    def get(self, key, generator, *args):
        if key not in self._cache:
            self._cache[key] = generator(*args)
        return self._cache[key]

    def player_sprite(self, width, height, color, state="idle"):
        key = f"player_{width}_{height}_{color}_{state}"
        return self.get(key, self._gen_player, width, height, color, state)

    def creature_sprite(self, name, width, height, color, features=None):
        key = f"creature_{name}_{width}_{height}_{color}"
        return self.get(key, self._gen_creature, width, height, color, name, features or {})

    def tile_sprite(self, tile_type, size, color):
        key = f"tile_{tile_type}_{size}_{color}"
        return self.get(key, self._gen_tile, tile_type, size, color)

    def bubble_sprite(self, radius, color=(100, 200, 255)):
        key = f"bubble_{radius}_{color}"
        return self.get(key, self._gen_bubble, radius, color)

    def npc_sprite(self, width, height, color):
        key = f"npc_{width}_{height}_{color}"
        return self.get(key, self._gen_npc, width, height, color)

    def pickup_sprite(self, name, width, height, color):
        key = f"pickup_{name}_{width}_{height}_{color}"
        return self.get(key, self._gen_pickup, name, width, height, color)

    def _gen_player(self, w, h, color, state):
        surf = pygame.Surface((w, h), pygame.SRCALPHA)
        pygame.draw.rect(surf, color, (2, 0, w - 4, h))
        # Eyes
        eye_y = h // 5
        pygame.draw.circle(surf, (255, 255, 255), (w // 3, eye_y), 4)
        pygame.draw.circle(surf, (255, 255, 255), (2 * w // 3, eye_y), 4)
        pygame.draw.circle(surf, (20, 20, 20), (w // 3 + 1, eye_y), 2)
        pygame.draw.circle(surf, (20, 20, 20), (2 * w // 3 + 1, eye_y), 2)
        # Legs
        pygame.draw.rect(surf, (color[0] // 2, color[1] // 2, color[2] // 2), (w // 4 - 3, h - 8, 6, 8))
        pygame.draw.rect(surf, (color[0] // 2, color[1] // 2, color[2] // 2), (3 * w // 4 - 3, h - 8, 6, 8))
        return surf

    def _gen_creature(self, w, h, color, name, features):
        surf = pygame.Surface((w, h), pygame.SRCALPHA)
        shape = features.get("shape", "ellipse")
        if shape == "ellipse":
            pygame.draw.ellipse(surf, color, (0, 0, w, h))
            pygame.draw.ellipse(surf, (min(255, color[0] + 40), min(255, color[1] + 40), min(255, color[2] + 40)),
                                (0, 0, w, h), 2)
        elif shape == "rect":
            pygame.draw.rect(surf, color, (0, h // 6, w, h * 2 // 3))
        elif shape == "triangle":
            pygame.draw.polygon(surf, color, [(w // 2, 0), (0, h), (w, h)])
        else:
            pygame.draw.ellipse(surf, color, (0, 0, w, h))

        # Eyes
        eye_y = h // 3
        eye_size = max(2, w // 10)
        pygame.draw.circle(surf, (255, 255, 255), (w // 3, eye_y), eye_size + 1)
        pygame.draw.circle(surf, (20, 20, 20), (w // 3 + 1, eye_y), eye_size - 1)

        # Legs
        num_legs = features.get("legs", 0)
        for i in range(num_legs):
            lx = int(w * (i + 1) / (num_legs + 1))
            pygame.draw.line(surf, (color[0] // 2, color[1] // 2, color[2] // 2),
                             (lx, h - 2), (lx + (-4 if i % 2 == 0 else 4), h + 6), 2)

        # Antennae
        if features.get("antennae"):
            pygame.draw.line(surf, color, (w // 3, 2), (w // 4, -8), 2)
            pygame.draw.line(surf, color, (2 * w // 3, 2), (3 * w // 4, -8), 2)

        # Fins
        if features.get("fins"):
            pygame.draw.polygon(surf, (min(255, color[0] + 30), min(255, color[1] + 30), min(255, color[2] + 30)),
                                [(0, h // 3), (-6, h // 2), (0, 2 * h // 3)])

        return surf

    def _gen_tile(self, tile_type, size, color):
        surf = pygame.Surface((size, size))
        surf.fill(color)
        if tile_type == "solid":
            darker = (max(0, color[0] - 30), max(0, color[1] - 30), max(0, color[2] - 30))
            pygame.draw.rect(surf, darker, (0, 0, size, size), 1)
        elif tile_type == "platform":
            pygame.draw.rect(surf, (min(255, color[0] + 40), min(255, color[1] + 40), min(255, color[2] + 40)),
                             (0, 0, size, 4))
        elif tile_type == "water":
            surf.set_alpha(140)
        elif tile_type == "lava":
            brighter = (min(255, color[0] + 60), min(255, color[1] + 20), 0)
            pygame.draw.rect(surf, brighter, (0, 0, size, 4))
        return surf

    def _gen_bubble(self, radius, color):
        size = radius * 2 + 4
        surf = pygame.Surface((size, size), pygame.SRCALPHA)
        center = size // 2
        pygame.draw.circle(surf, (*color, 80), (center, center), radius)
        pygame.draw.circle(surf, (*color, 160), (center, center), radius, 2)
        # Highlight
        pygame.draw.circle(surf, (255, 255, 255, 120), (center - radius // 3, center - radius // 3), radius // 4)
        return surf

    def _gen_npc(self, w, h, color):
        surf = pygame.Surface((w, h), pygame.SRCALPHA)
        # Body (lab coat)
        pygame.draw.rect(surf, (240, 240, 240), (4, h // 4, w - 8, h * 3 // 4))
        # Head
        pygame.draw.circle(surf, color, (w // 2, h // 5), w // 4)
        # Glasses
        pygame.draw.circle(surf, (200, 200, 255), (w // 2 - 5, h // 5), 4, 1)
        pygame.draw.circle(surf, (200, 200, 255), (w // 2 + 5, h // 5), 4, 1)
        pygame.draw.line(surf, (200, 200, 255), (w // 2 - 1, h // 5), (w // 2 + 1, h // 5), 1)
        # Wild hair
        for angle in range(-60, 61, 20):
            rad = math.radians(angle - 90)
            ex = int(w // 2 + math.cos(rad) * (w // 3 + 4))
            ey = int(h // 5 + math.sin(rad) * (w // 3 + 4))
            pygame.draw.line(surf, (200, 200, 200), (w // 2, h // 5 - w // 4), (ex, ey), 2)
        return surf

    def _gen_pickup(self, name, w, h, color):
        surf = pygame.Surface((w, h), pygame.SRCALPHA)
        if name == "bubble_gun":
            pygame.draw.rect(surf, color, (4, h // 3, w - 8, h // 3))
            pygame.draw.rect(surf, (min(255, color[0] + 60), min(255, color[1] + 60), min(255, color[2] + 60)),
                             (w - 12, h // 3 - 4, 10, h // 3 + 8), border_radius=3)
            pygame.draw.circle(surf, (100, 200, 255, 160), (4, h // 2), 6)
        elif name == "time_machine_piece":
            pygame.draw.polygon(surf, color, [(w // 2, 2), (w - 2, h // 2), (w // 2, h - 2), (2, h // 2)])
            pygame.draw.polygon(surf, (255, 255, 200), [(w // 2, 2), (w - 2, h // 2), (w // 2, h - 2), (2, h // 2)], 2)
            # Glow
            glow = pygame.Surface((w + 10, h + 10), pygame.SRCALPHA)
            pygame.draw.ellipse(glow, (255, 255, 100, 30), (0, 0, w + 10, h + 10))
            surf.blit(glow, (-5, -5))
        return surf
