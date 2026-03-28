import pygame
import random
import math


class Particle:
    def __init__(self, x, y, vx, vy, color, lifetime, size=3, gravity=0, shrink=True):
        self.x = x
        self.y = y
        self.vx = vx
        self.vy = vy
        self.color = color
        self.lifetime = lifetime
        self.max_lifetime = lifetime
        self.size = size
        self.gravity = gravity
        self.shrink = shrink
        self.alive = True

    def update(self, dt):
        self.x += self.vx * dt
        self.y += self.vy * dt
        self.vy += self.gravity * dt
        self.lifetime -= dt
        if self.lifetime <= 0:
            self.alive = False

    def draw(self, renderer, camera):
        if not self.alive:
            return
        ratio = self.lifetime / self.max_lifetime
        size = max(1, int(self.size * ratio)) if self.shrink else self.size
        alpha = int(255 * ratio)
        sx, sy = camera.apply_pos(int(self.x), int(self.y))

        if 0 <= sx <= renderer.width and 0 <= sy <= renderer.height:
            color = (*self.color[:3],) if len(self.color) == 3 else self.color[:3]
            pygame.draw.circle(renderer.screen, color, (sx, sy), size)


class ParticleSystem:
    def __init__(self):
        self.particles = []

    def update(self, dt):
        for p in self.particles[:]:
            p.update(dt)
            if not p.alive:
                self.particles.remove(p)

    def draw(self, renderer, camera):
        for p in self.particles:
            p.draw(renderer, camera)

    def emit(self, x, y, effect_type, count=None):
        if effect_type == "bubble_pop":
            self._emit_bubble_pop(x, y, count or 8)
        elif effect_type == "capture":
            self._emit_capture(x, y, count or 12)
        elif effect_type == "hit":
            self._emit_hit(x, y, count or 6)
        elif effect_type == "break":
            self._emit_break(x, y, count or 10)
        elif effect_type == "lava_ember":
            self._emit_lava_ember(x, y, count or 3)
        elif effect_type == "splash":
            self._emit_splash(x, y, count or 8)

    def _emit_bubble_pop(self, x, y, count):
        for _ in range(count):
            angle = random.uniform(0, math.pi * 2)
            speed = random.uniform(40, 120)
            self.particles.append(Particle(
                x, y,
                math.cos(angle) * speed, math.sin(angle) * speed,
                (100, 200, 255), random.uniform(0.3, 0.6),
                size=random.randint(2, 5), gravity=50
            ))

    def _emit_capture(self, x, y, count):
        for _ in range(count):
            angle = random.uniform(0, math.pi * 2)
            speed = random.uniform(30, 100)
            color = random.choice([(255, 255, 100), (255, 200, 50), (200, 255, 150)])
            self.particles.append(Particle(
                x, y,
                math.cos(angle) * speed, math.sin(angle) * speed - 40,
                color, random.uniform(0.5, 1.0),
                size=random.randint(2, 4), gravity=-30
            ))

    def _emit_hit(self, x, y, count):
        for _ in range(count):
            angle = random.uniform(-math.pi * 0.3, math.pi * 0.3)
            speed = random.uniform(60, 150)
            self.particles.append(Particle(
                x, y,
                math.cos(angle) * speed, math.sin(angle) * speed - 50,
                (255, 255, 200), random.uniform(0.2, 0.4),
                size=random.randint(2, 4), gravity=100
            ))

    def _emit_break(self, x, y, count):
        for _ in range(count):
            angle = random.uniform(0, math.pi * 2)
            speed = random.uniform(50, 150)
            color = random.choice([(120, 100, 80), (90, 75, 60), (140, 120, 100)])
            self.particles.append(Particle(
                x, y,
                math.cos(angle) * speed, math.sin(angle) * speed - 80,
                color, random.uniform(0.3, 0.8),
                size=random.randint(3, 6), gravity=300
            ))

    def _emit_lava_ember(self, x, y, count):
        for _ in range(count):
            self.particles.append(Particle(
                x + random.uniform(-20, 20), y,
                random.uniform(-10, 10), random.uniform(-100, -40),
                random.choice([(255, 150, 30), (255, 80, 20), (255, 200, 50)]),
                random.uniform(0.5, 1.5),
                size=random.randint(2, 4), gravity=-10
            ))

    def _emit_splash(self, x, y, count):
        for _ in range(count):
            angle = random.uniform(-math.pi * 0.8, -math.pi * 0.2)
            speed = random.uniform(40, 100)
            self.particles.append(Particle(
                x, y,
                math.cos(angle) * speed, math.sin(angle) * speed,
                (80, 140, 220), random.uniform(0.3, 0.6),
                size=random.randint(2, 4), gravity=200
            ))
