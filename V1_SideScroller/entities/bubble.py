import pygame
import math


class Bubble:
    SPEED = 500.0
    LIFETIME = 2.0
    RADIUS = 10
    FLOAT_SPEED = -60.0  # upward drift after missing

    def __init__(self, x, y, target_x, target_y, weapon_level=1):
        self.x = float(x)
        self.y = float(y)
        self.radius = self.RADIUS
        self.weapon_level = weapon_level
        self.alive = True
        self.lifetime = self.LIFETIME

        dx = target_x - x
        dy = target_y - y
        dist = math.hypot(dx, dy)
        if dist < 1:
            dist = 1
        self.vx = (dx / dist) * self.SPEED
        self.vy = (dy / dist) * self.SPEED

        self.captured_creature = None
        self.capturing = False
        self.capture_timer = 0.0
        self.floating = False
        self.popped = False

    @property
    def rect(self):
        return pygame.Rect(int(self.x - self.radius), int(self.y - self.radius),
                           self.radius * 2, self.radius * 2)

    def update(self, dt, tilemap):
        if not self.alive:
            return

        if self.capturing:
            self.capture_timer -= dt
            self.vy = self.FLOAT_SPEED * 2
            self.vx *= 0.95
            self.y += self.vy * dt
            self.x += self.vx * dt
            if self.capture_timer <= 0:
                self.alive = False
            return

        if self.floating:
            self.vy = self.FLOAT_SPEED
            self.vx *= 0.98
            self.y += self.vy * dt
            self.x += self.vx * dt
            self.lifetime -= dt
            if self.lifetime <= 0:
                self.alive = False
                self.popped = True
            return

        self.x += self.vx * dt
        self.y += self.vy * dt
        self.vy += 100 * dt  # slight arc

        self.lifetime -= dt
        if self.lifetime <= 0:
            self.floating = True
            self.lifetime = 1.0
            self.vx *= 0.2
            return

        # Wall collision
        collisions = tilemap.get_collisions(self.rect)
        for tile_rect, tile_type in collisions:
            if tile_type in ("solid", "breakable"):
                self.alive = False
                self.popped = True
                return

    def try_capture(self, creature, weapon_level):
        if creature.capture_difficulty <= weapon_level:
            self.capturing = True
            self.capture_timer = 0.8
            self.captured_creature = creature
            creature.state = "captured"
            return True
        else:
            self.alive = False
            self.popped = True
            creature.become_aggro()
            return False

    def draw(self, renderer, camera, assets):
        if not self.alive:
            return

        sprite = assets.bubble_sprite(self.radius)
        pos = camera.apply_pos(int(self.x - self.radius - 2), int(self.y - self.radius - 2))
        renderer.screen.blit(sprite, pos)

        if self.capturing and self.captured_creature:
            cx, cy = camera.apply_pos(int(self.x), int(self.y))
            scale = max(0.3, self.capture_timer / 0.8)
            size = int(self.captured_creature.width * scale)
            pygame.draw.circle(renderer.screen, self.captured_creature.color,
                               (int(cx), int(cy)), max(2, size // 2))
