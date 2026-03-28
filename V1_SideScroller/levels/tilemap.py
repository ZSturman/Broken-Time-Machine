import pygame


TILE_SIZE = 40

TILE_TYPES = {
    0: None,          # air
    1: "solid",
    2: "platform",
    3: "water",
    4: "lava",
    5: "rift",
    6: "checkpoint",
    7: "breakable",
}

# Default color palettes per biome
BIOME_COLORS = {
    "archean": {
        "solid": (80, 60, 50),
        "platform": (100, 80, 65),
        "lava": (220, 80, 20),
        "rift": (120, 60, 200),
        "checkpoint": (60, 200, 60),
        "breakable": (110, 90, 70),
        "bg": (30, 15, 10),
        "water": (40, 60, 100),
    },
    "lab": {
        "solid": (80, 75, 70),
        "platform": (120, 100, 80),
        "rift": (120, 60, 200),
        "checkpoint": (60, 200, 60),
        "breakable": (100, 90, 80),
        "bg": (40, 35, 45),
        "water": (40, 60, 100),
        "lava": (220, 80, 20),
    },
    "cambrian": {
        "solid": (50, 70, 90),
        "platform": (70, 90, 100),
        "water": (20, 50, 120),
        "rift": (120, 60, 200),
        "checkpoint": (60, 200, 60),
        "breakable": (60, 80, 95),
        "bg": (10, 25, 60),
        "lava": (220, 80, 20),
    },
}


class Tilemap:
    def __init__(self, grid, biome="archean", rift_targets=None):
        self.grid = grid
        self.rows = len(grid)
        self.cols = max(len(row) for row in grid) if grid else 0
        self.biome = biome
        self.colors = BIOME_COLORS.get(biome, BIOME_COLORS["archean"])
        self.tile_size = TILE_SIZE
        self.rift_targets = rift_targets or {}

        self.width = self.cols * TILE_SIZE
        self.height = self.rows * TILE_SIZE

        self._broken = set()  # (col, row) of broken tiles
        self._lava_row = None  # for rising lava

    def get_tile(self, col, row):
        if (col, row) in self._broken:
            return None
        if 0 <= row < self.rows and 0 <= col < len(self.grid[row]):
            return TILE_TYPES.get(self.grid[row][col], None)
        return None

    def get_tile_rect(self, col, row):
        return pygame.Rect(col * TILE_SIZE, row * TILE_SIZE, TILE_SIZE, TILE_SIZE)

    def get_collisions(self, entity_rect):
        collisions = []
        left_col = max(0, entity_rect.left // TILE_SIZE)
        right_col = min(self.cols - 1, entity_rect.right // TILE_SIZE)
        top_row = max(0, entity_rect.top // TILE_SIZE)
        bottom_row = min(self.rows - 1, entity_rect.bottom // TILE_SIZE)

        for row in range(top_row, bottom_row + 1):
            for col in range(left_col, right_col + 1):
                tile_type = self.get_tile(col, row)
                if tile_type and tile_type not in ("rift", "checkpoint"):
                    tile_rect = self.get_tile_rect(col, row)
                    if entity_rect.colliderect(tile_rect):
                        collisions.append((tile_rect, tile_type))
        return collisions

    def get_tiles_at_rect(self, entity_rect, tile_type_filter):
        results = []
        left_col = max(0, entity_rect.left // TILE_SIZE)
        right_col = min(self.cols - 1, entity_rect.right // TILE_SIZE)
        top_row = max(0, entity_rect.top // TILE_SIZE)
        bottom_row = min(self.rows - 1, entity_rect.bottom // TILE_SIZE)

        for row in range(top_row, bottom_row + 1):
            for col in range(left_col, right_col + 1):
                tile_type = self.get_tile(col, row)
                if tile_type == tile_type_filter:
                    results.append(self.get_tile_rect(col, row))
        return results

    def get_rift_at(self, entity_rect):
        rifts = self.get_tiles_at_rect(entity_rect, "rift")
        if rifts:
            for rift_rect in rifts:
                col = rift_rect.x // TILE_SIZE
                row = rift_rect.y // TILE_SIZE
                target = self.rift_targets.get(f"{col},{row}")
                if target:
                    return target
            # Default rift target
            return self.rift_targets.get("default")
        return None

    def get_checkpoint_at(self, entity_rect):
        return len(self.get_tiles_at_rect(entity_rect, "checkpoint")) > 0

    def break_tile(self, col, row):
        if self.get_tile(col, row) == "breakable":
            self._broken.add((col, row))
            return True
        return False

    def set_lava_row(self, row):
        """Set lava from this row downward for rising lava mechanic."""
        self._lava_row = row

    def apply_rising_lava(self, row):
        """Convert tiles at the given row to lava."""
        if row < 0 or row >= self.rows:
            return
        for col in range(self.cols):
            if self.grid[row][col] == 0:
                self.grid[row][col] = 4

    def draw(self, renderer, camera, assets):
        # Only draw visible tiles
        cam_left = int(camera.x) // TILE_SIZE
        cam_right = (int(camera.x) + camera.width) // TILE_SIZE + 1
        cam_top = int(camera.y) // TILE_SIZE
        cam_bottom = (int(camera.y) + camera.height) // TILE_SIZE + 1

        cam_left = max(0, cam_left)
        cam_right = min(self.cols, cam_right)
        cam_top = max(0, cam_top)
        cam_bottom = min(self.rows, cam_bottom)

        for row in range(cam_top, cam_bottom):
            for col in range(cam_left, cam_right):
                tile_type = self.get_tile(col, row)
                if tile_type is None:
                    continue

                color = self.colors.get(tile_type, (128, 128, 128))
                tile_rect = self.get_tile_rect(col, row)
                screen_rect = camera.apply(tile_rect)

                if tile_type == "water":
                    water_surf = pygame.Surface((TILE_SIZE, TILE_SIZE), pygame.SRCALPHA)
                    water_surf.fill((*color, 120))
                    renderer.screen.blit(water_surf, (screen_rect.x, screen_rect.y))
                    # Wavy top line
                    import math
                    wave_y = screen_rect.y + int(math.sin(pygame.time.get_ticks() * 0.003 + col * 0.8) * 3)
                    pygame.draw.line(renderer.screen, (100, 160, 220), (screen_rect.x, wave_y),
                                     (screen_rect.right, wave_y), 2)
                elif tile_type == "rift":
                    # Purple swirling portal
                    cx = screen_rect.centerx
                    cy = screen_rect.centery
                    import math
                    t = pygame.time.get_ticks() * 0.003
                    for i in range(3):
                        r = 12 + i * 4 + int(math.sin(t + i) * 3)
                        alpha = 180 - i * 40
                        c = (120 + i * 30, 50, 200 + i * 20)
                        pygame.draw.circle(renderer.screen, c, (cx, cy), r, 2)
                elif tile_type == "checkpoint":
                    pygame.draw.rect(renderer.screen, color, screen_rect)
                    # Flag
                    pygame.draw.line(renderer.screen, (255, 255, 255),
                                     (screen_rect.centerx, screen_rect.top),
                                     (screen_rect.centerx, screen_rect.top - 12), 2)
                    pygame.draw.polygon(renderer.screen, (200, 50, 50),
                                        [(screen_rect.centerx, screen_rect.top - 12),
                                         (screen_rect.centerx + 10, screen_rect.top - 8),
                                         (screen_rect.centerx, screen_rect.top - 4)])
                elif tile_type == "lava":
                    pygame.draw.rect(renderer.screen, color, screen_rect)
                    # Animated bright spots
                    import math
                    t = pygame.time.get_ticks() * 0.005 + col * 1.3
                    bx = screen_rect.x + int((math.sin(t) * 0.5 + 0.5) * TILE_SIZE)
                    by = screen_rect.y + int((math.cos(t * 1.3) * 0.5 + 0.5) * TILE_SIZE * 0.5)
                    pygame.draw.circle(renderer.screen, (255, 200, 50), (bx, by), 4)
                elif tile_type == "breakable":
                    pygame.draw.rect(renderer.screen, color, screen_rect)
                    # Crack lines
                    pygame.draw.line(renderer.screen, (60, 50, 40),
                                     (screen_rect.x + 5, screen_rect.y + 5),
                                     (screen_rect.centerx, screen_rect.centery), 1)
                    pygame.draw.line(renderer.screen, (60, 50, 40),
                                     (screen_rect.right - 8, screen_rect.y + 8),
                                     (screen_rect.centerx + 5, screen_rect.bottom - 5), 1)
                else:
                    pygame.draw.rect(renderer.screen, color, screen_rect)
                    darker = (max(0, color[0] - 25), max(0, color[1] - 25), max(0, color[2] - 25))
                    pygame.draw.rect(renderer.screen, darker, screen_rect, 1)
