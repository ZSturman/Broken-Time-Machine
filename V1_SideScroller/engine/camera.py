import pygame
import math


class Camera:
    def __init__(self, width, height):
        self.width = width
        self.height = height
        self.x = 0.0
        self.y = 0.0
        self.target_x = 0.0
        self.target_y = 0.0
        self.lerp_speed = 0.08
        self.level_width = width
        self.level_height = height
        self.shake_amount = 0.0
        self.shake_decay = 0.9
        self.shake_offset_x = 0.0
        self.shake_offset_y = 0.0

    def set_level_bounds(self, level_width, level_height):
        self.level_width = level_width
        self.level_height = level_height

    def follow(self, target_rect):
        self.target_x = target_rect.centerx - self.width // 2
        self.target_y = target_rect.centery - self.height // 2

    def update(self):
        self.x += (self.target_x - self.x) * self.lerp_speed
        self.y += (self.target_y - self.y) * self.lerp_speed

        self.x = max(0, min(self.x, self.level_width - self.width))
        self.y = max(0, min(self.y, self.level_height - self.height))

        if self.shake_amount > 0.5:
            import random
            self.shake_offset_x = random.uniform(-self.shake_amount, self.shake_amount)
            self.shake_offset_y = random.uniform(-self.shake_amount, self.shake_amount)
            self.shake_amount *= self.shake_decay
        else:
            self.shake_amount = 0
            self.shake_offset_x = 0
            self.shake_offset_y = 0

    def shake(self, amount):
        self.shake_amount = max(self.shake_amount, amount)

    def apply(self, rect):
        return pygame.Rect(
            rect.x - int(self.x + self.shake_offset_x),
            rect.y - int(self.y + self.shake_offset_y),
            rect.width,
            rect.height,
        )

    def apply_pos(self, x, y):
        return (
            x - int(self.x + self.shake_offset_x),
            y - int(self.y + self.shake_offset_y),
        )

    def snap_to(self, target_rect):
        self.x = target_rect.centerx - self.width // 2
        self.y = target_rect.centery - self.height // 2
        self.x = max(0, min(self.x, self.level_width - self.width))
        self.y = max(0, min(self.y, self.level_height - self.height))
        self.target_x = self.x
        self.target_y = self.y
