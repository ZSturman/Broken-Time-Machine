import pygame


class Renderer:
    """Layered rendering: background -> tiles -> entities -> particles -> HUD."""

    def __init__(self, screen):
        self.screen = screen
        self.width = screen.get_width()
        self.height = screen.get_height()

    def clear(self, color=(0, 0, 0)):
        self.screen.fill(color)

    def draw_background(self, camera, bg_color, parallax_layers=None):
        self.screen.fill(bg_color)
        if parallax_layers:
            for layer_color, y_offset, speed in parallax_layers:
                x = int(-camera.x * speed) % self.width
                pygame.draw.rect(self.screen, layer_color, (x, y_offset, self.width, 40))
                pygame.draw.rect(self.screen, layer_color, (x - self.width, y_offset, self.width, 40))

    def draw_rect(self, color, rect, camera=None, width=0):
        if camera:
            rect = camera.apply(rect)
        pygame.draw.rect(self.screen, color, rect, width)

    def draw_surface(self, surface, pos, camera=None):
        if camera:
            pos = camera.apply_pos(pos[0], pos[1])
        self.screen.blit(surface, pos)

    def draw_circle(self, color, center, radius, camera=None, width=0):
        if camera:
            center = camera.apply_pos(center[0], center[1])
        pygame.draw.circle(self.screen, color, (int(center[0]), int(center[1])), radius, width)

    def draw_line(self, color, start, end, camera=None, width=1):
        if camera:
            start = camera.apply_pos(start[0], start[1])
            end = camera.apply_pos(end[0], end[1])
        pygame.draw.line(self.screen, color, start, end, width)

    def draw_text(self, text, x, y, color=(255, 255, 255), size=24, font_name=None, center=False):
        font = pygame.font.SysFont(font_name or "monospace", size)
        surface = font.render(str(text), True, color)
        if center:
            x -= surface.get_width() // 2
            y -= surface.get_height() // 2
        self.screen.blit(surface, (x, y))
        return surface.get_width(), surface.get_height()

    def draw_text_box(self, text, x, y, max_width, color=(255, 255, 255), bg_color=(0, 0, 0, 200),
                      size=20, padding=12):
        font = pygame.font.SysFont("monospace", size)
        words = text.split(" ")
        lines = []
        current_line = ""
        for word in words:
            test = current_line + (" " if current_line else "") + word
            if font.size(test)[0] <= max_width - padding * 2:
                current_line = test
            else:
                if current_line:
                    lines.append(current_line)
                current_line = word
        if current_line:
            lines.append(current_line)

        line_height = font.get_linesize()
        box_height = line_height * len(lines) + padding * 2
        box_width = max_width

        bg_surf = pygame.Surface((box_width, box_height), pygame.SRCALPHA)
        bg_surf.fill(bg_color)
        self.screen.blit(bg_surf, (x, y))
        pygame.draw.rect(self.screen, color, (x, y, box_width, box_height), 2)

        for i, line in enumerate(lines):
            surf = font.render(line, True, color)
            self.screen.blit(surf, (x + padding, y + padding + i * line_height))

        return box_height

    def draw_bar(self, x, y, width, height, ratio, fg_color, bg_color=(40, 40, 40), border_color=(200, 200, 200)):
        ratio = max(0, min(1, ratio))
        pygame.draw.rect(self.screen, bg_color, (x, y, width, height))
        pygame.draw.rect(self.screen, fg_color, (x, y, int(width * ratio), height))
        pygame.draw.rect(self.screen, border_color, (x, y, width, height), 1)

    def flip(self):
        pygame.display.flip()
