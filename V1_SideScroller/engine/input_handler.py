import pygame


class InputHandler:
    def __init__(self):
        self.keys_pressed = set()
        self.keys_just_pressed = set()
        self.keys_just_released = set()
        self.mouse_pos = (0, 0)
        self.mouse_buttons = [False, False, False]
        self.mouse_just_pressed = [False, False, False]
        self.quit_requested = False

    def update(self, events):
        self.keys_just_pressed.clear()
        self.keys_just_released.clear()
        self.mouse_just_pressed = [False, False, False]
        self.quit_requested = False

        for event in events:
            if event.type == pygame.QUIT:
                self.quit_requested = True
            elif event.type == pygame.KEYDOWN:
                self.keys_pressed.add(event.key)
                self.keys_just_pressed.add(event.key)
            elif event.type == pygame.KEYUP:
                self.keys_pressed.discard(event.key)
                self.keys_just_released.add(event.key)
            elif event.type == pygame.MOUSEMOTION:
                self.mouse_pos = event.pos
            elif event.type == pygame.MOUSEBUTTONDOWN:
                if event.button <= 3:
                    self.mouse_buttons[event.button - 1] = True
                    self.mouse_just_pressed[event.button - 1] = True
            elif event.type == pygame.MOUSEBUTTONUP:
                if event.button <= 3:
                    self.mouse_buttons[event.button - 1] = False

    def is_held(self, key):
        return key in self.keys_pressed

    def is_pressed(self, key):
        return key in self.keys_just_pressed

    def is_released(self, key):
        return key in self.keys_just_released

    def move_left(self):
        return self.is_held(pygame.K_a) or self.is_held(pygame.K_LEFT)

    def move_right(self):
        return self.is_held(pygame.K_d) or self.is_held(pygame.K_RIGHT)

    def move_up(self):
        return self.is_held(pygame.K_w) or self.is_held(pygame.K_UP)

    def move_down(self):
        return self.is_held(pygame.K_s) or self.is_held(pygame.K_DOWN)

    def jump(self):
        return self.is_pressed(pygame.K_SPACE)

    def jump_held(self):
        return self.is_held(pygame.K_SPACE)

    def dash(self):
        return self.is_pressed(pygame.K_LSHIFT) or self.is_pressed(pygame.K_RSHIFT)

    def interact(self):
        return self.is_pressed(pygame.K_e)

    def melee(self):
        return self.is_pressed(pygame.K_f)

    def shoot(self):
        return self.mouse_just_pressed[0]

    def pause(self):
        return self.is_pressed(pygame.K_ESCAPE)

    def inventory(self):
        return self.is_pressed(pygame.K_TAB)

    def get_mouse_world_pos(self, camera):
        mx, my = self.mouse_pos
        return (mx + int(camera.x), my + int(camera.y))
