import pygame
import math


class Player:
    WIDTH = 28
    HEIGHT = 44
    COLOR = (60, 180, 120)

    # Movement tuning - 6 frames to top speed, 3 frames to stop (at 60fps)
    MAX_SPEED = 280.0
    ACCEL = MAX_SPEED / (6.0 / 60.0)         # reach max in 6 frames
    DECEL = MAX_SPEED / (3.0 / 60.0)         # stop in 3 frames
    RUN_MULTIPLIER = 1.0
    BACKWARD_MULT = 0.5

    # Jump
    GRAVITY = 1200.0
    JUMP_VELOCITY = -480.0
    JUMP_CUT_MULT = 0.4
    COYOTE_TIME = 0.08
    MAX_FALL = 800.0

    # Dash
    DASH_SPEED = 600.0
    DASH_DURATION = 0.15
    DASH_COOLDOWN = 0.6

    # Swim
    SWIM_SPEED = 160.0
    SWIM_GRAVITY = 200.0
    SWIM_BUOYANCY = 180.0
    AIR_MAX = 5.0  # seconds
    AIR_DRAIN = 1.0  # per second underwater

    # Combat
    MELEE_RANGE = 50
    MELEE_DAMAGE = 1
    MELEE_COOLDOWN = 0.3
    INVULN_TIME = 1.0
    MAX_HEALTH = 3

    def __init__(self, x, y):
        self.rect = pygame.Rect(x, y, self.WIDTH, self.HEIGHT)
        self.vx = 0.0
        self.vy = 0.0
        self.facing = 1  # 1=right, -1=left
        self.on_ground = False
        self.coyote_timer = 0.0
        self.jump_held = False
        self.has_jumped = False

        self.dashing = False
        self.dash_timer = 0.0
        self.dash_cooldown_timer = 0.0
        self.dash_dir = 1

        self.swimming = False
        self.air = self.AIR_MAX
        self.air_max = self.AIR_MAX

        self.health = self.MAX_HEALTH
        self.max_health = self.MAX_HEALTH
        self.invuln_timer = 0.0
        self.alive = True

        self.melee_cooldown_timer = 0.0
        self.melee_active = False
        self.melee_timer = 0.0

        self.has_gun = False
        self.state = "idle"

        # Checkpoint
        self.checkpoint_x = x
        self.checkpoint_y = y

    def update(self, dt, input_handler, tilemap, camera):
        if not self.alive:
            return

        self.invuln_timer = max(0, self.invuln_timer - dt)
        self.dash_cooldown_timer = max(0, self.dash_cooldown_timer - dt)
        self.melee_cooldown_timer = max(0, self.melee_cooldown_timer - dt)

        # Facing toward mouse
        mx, my = input_handler.get_mouse_world_pos(camera)
        if mx > self.rect.centerx:
            self.facing = 1
        elif mx < self.rect.centerx:
            self.facing = -1

        # Dashing
        if self.dashing:
            self.dash_timer -= dt
            self.vx = self.DASH_SPEED * self.dash_dir
            self.vy = 0
            if self.dash_timer <= 0:
                self.dashing = False
        else:
            self._handle_horizontal(dt, input_handler)
            self._handle_vertical(dt, input_handler)

        if input_handler.dash() and self.dash_cooldown_timer <= 0 and not self.dashing:
            self.dashing = True
            self.dash_timer = self.DASH_DURATION
            self.dash_cooldown_timer = self.DASH_COOLDOWN
            self.dash_dir = self.facing

        # Melee
        if input_handler.melee() and self.melee_cooldown_timer <= 0:
            self.melee_active = True
            self.melee_timer = 0.15
            self.melee_cooldown_timer = self.MELEE_COOLDOWN

        if self.melee_active:
            self.melee_timer -= dt
            if self.melee_timer <= 0:
                self.melee_active = False

        # Apply movement
        new_x = self.rect.x + self.vx * dt
        new_y = self.rect.y + self.vy * dt

        # Collision X
        self.rect.x = int(new_x)
        collisions = tilemap.get_collisions(self.rect)
        for tile_rect, tile_type in collisions:
            if tile_type in ("solid", "breakable"):
                if self.vx > 0:
                    self.rect.right = tile_rect.left
                elif self.vx < 0:
                    self.rect.left = tile_rect.right
                self.vx = 0

        # Collision Y
        self.rect.y = int(new_y)
        self.on_ground = False
        collisions = tilemap.get_collisions(self.rect)
        for tile_rect, tile_type in collisions:
            if tile_type == "solid" or tile_type == "breakable":
                if self.vy > 0:
                    self.rect.bottom = tile_rect.top
                    self.on_ground = True
                    self.vy = 0
                elif self.vy < 0:
                    self.rect.top = tile_rect.bottom
                    self.vy = 0
            elif tile_type == "platform":
                # One-way: only collide falling down and feet near top
                if self.vy > 0 and self.rect.bottom <= tile_rect.top + 12:
                    self.rect.bottom = tile_rect.top
                    self.on_ground = True
                    self.vy = 0

        # Coyote time
        if self.on_ground:
            self.coyote_timer = self.COYOTE_TIME
            self.has_jumped = False
        else:
            self.coyote_timer = max(0, self.coyote_timer - dt)

        # Swimming check
        water_tiles = tilemap.get_tiles_at_rect(self.rect, "water")
        was_swimming = self.swimming
        self.swimming = len(water_tiles) > 0

        if self.swimming:
            self.air -= self.AIR_DRAIN * dt
            if self.air <= 0:
                self.air = 0
                self.take_damage(1)
        else:
            self.air = min(self.air + 2.0 * dt, self.air_max)

        # Lava check
        lava_tiles = tilemap.get_tiles_at_rect(self.rect, "lava")
        if lava_tiles:
            self.take_damage(self.max_health)

        # Update state for animation
        if self.dashing:
            self.state = "dash"
        elif self.swimming:
            self.state = "swim"
        elif not self.on_ground:
            self.state = "jump"
        elif abs(self.vx) > 20:
            self.state = "run"
        else:
            self.state = "idle"

    def _handle_horizontal(self, dt, input_handler):
        moving = False
        if input_handler.move_right():
            target = self.MAX_SPEED
            self.vx = min(self.vx + self.ACCEL * dt, target)
            moving = True
        elif input_handler.move_left():
            target = -self.MAX_SPEED
            self.vx = max(self.vx - self.ACCEL * dt, target)
            moving = True

        if not moving:
            # Decelerate
            if self.vx > 0:
                self.vx = max(0, self.vx - self.DECEL * dt)
            elif self.vx < 0:
                self.vx = min(0, self.vx + self.DECEL * dt)

    def _handle_vertical(self, dt, input_handler):
        if self.swimming:
            if input_handler.move_up():
                self.vy -= self.SWIM_BUOYANCY * dt * 3
            elif input_handler.move_down():
                self.vy += self.SWIM_SPEED * dt * 3
            else:
                self.vy += (self.SWIM_GRAVITY - self.SWIM_BUOYANCY) * dt

            self.vy = max(-self.SWIM_SPEED * 1.5, min(self.SWIM_SPEED * 1.5, self.vy))
            # Dampen horizontal in water
            self.vx *= 0.95
        else:
            self.vy += self.GRAVITY * dt
            self.vy = min(self.vy, self.MAX_FALL)

            if input_handler.jump() and (self.coyote_timer > 0 or self.on_ground) and not self.has_jumped:
                self.vy = self.JUMP_VELOCITY
                self.has_jumped = True
                self.coyote_timer = 0
                self.on_ground = False

            if not input_handler.jump_held() and self.vy < 0 and self.has_jumped:
                self.vy *= self.JUMP_CUT_MULT

    def take_damage(self, amount):
        if self.invuln_timer > 0:
            return
        self.health -= amount
        self.invuln_timer = self.INVULN_TIME
        if self.health <= 0:
            self.health = 0
            self.alive = False

    def heal(self, amount):
        self.health = min(self.max_health, self.health + amount)

    def respawn(self):
        self.rect.x = self.checkpoint_x
        self.rect.y = self.checkpoint_y
        self.health = self.max_health
        self.air = self.air_max
        self.alive = True
        self.vx = 0
        self.vy = 0
        self.invuln_timer = self.INVULN_TIME

    def set_checkpoint(self, x, y):
        self.checkpoint_x = x
        self.checkpoint_y = y

    def get_melee_rect(self):
        if self.facing > 0:
            return pygame.Rect(self.rect.right, self.rect.y - 5, self.MELEE_RANGE, self.HEIGHT + 10)
        else:
            return pygame.Rect(self.rect.left - self.MELEE_RANGE, self.rect.y - 5, self.MELEE_RANGE, self.HEIGHT + 10)

    def draw(self, renderer, camera, assets):
        color = self.COLOR
        if self.invuln_timer > 0:
            # Flash
            if int(self.invuln_timer * 10) % 2 == 0:
                color = (255, 255, 255)

        sprite = assets.player_sprite(self.WIDTH, self.HEIGHT, color, self.state)
        if self.facing < 0:
            sprite = pygame.transform.flip(sprite, True, False)
        pos = camera.apply_pos(self.rect.x, self.rect.y)
        renderer.screen.blit(sprite, pos)

        # Melee swing visual
        if self.melee_active:
            melee_rect = self.get_melee_rect()
            screen_rect = camera.apply(melee_rect)
            s = pygame.Surface((screen_rect.width, screen_rect.height), pygame.SRCALPHA)
            s.fill((255, 255, 200, 80))
            renderer.screen.blit(s, (screen_rect.x, screen_rect.y))

        # Gun indicator
        if self.has_gun:
            gx = self.rect.centerx + self.facing * 14
            gy = self.rect.centery + 2
            gx, gy = camera.apply_pos(gx, gy)
            pygame.draw.rect(renderer.screen, (100, 150, 200), (gx, gy, 12 * self.facing, 5))
