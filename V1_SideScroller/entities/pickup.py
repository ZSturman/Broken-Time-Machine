import pygame
import math


class Pickup:
    def __init__(self, x, y, pickup_data):
        self.name = pickup_data["name"]
        self.width = pickup_data.get("width", 24)
        self.height = pickup_data.get("height", 24)
        self.color = tuple(pickup_data.get("color", [255, 200, 50]))
        self.rect = pygame.Rect(x, y, self.width, self.height)
        self.collected = False
        self.bob_offset = 0.0
        self.action = pickup_data.get("action", None)

    def update(self, dt):
        self.bob_offset = math.sin(pygame.time.get_ticks() * 0.003) * 4

    def check_collect(self, player_rect):
        if self.collected:
            return False
        if self.rect.colliderect(player_rect):
            self.collected = True
            return True
        return False

    def draw(self, renderer, camera, assets):
        if self.collected:
            return
        sprite = assets.pickup_sprite(self.name, self.width, self.height, self.color)
        pos = camera.apply_pos(self.rect.x, self.rect.y + int(self.bob_offset))
        renderer.screen.blit(sprite, pos)

        # Glow pulse
        alpha = int(80 + 40 * math.sin(pygame.time.get_ticks() * 0.004))
        glow = pygame.Surface((self.width + 16, self.height + 16), pygame.SRCALPHA)
        pygame.draw.ellipse(glow, (*self.color, alpha), (0, 0, self.width + 16, self.height + 16))
        glow_pos = camera.apply_pos(self.rect.x - 8, self.rect.y - 8 + int(self.bob_offset))
        renderer.screen.blit(glow, glow_pos)
