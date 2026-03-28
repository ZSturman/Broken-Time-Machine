import pygame


class NPC:
    WIDTH = 30
    HEIGHT = 50

    def __init__(self, x, y, npc_data):
        self.rect = pygame.Rect(x, y, self.WIDTH, self.HEIGHT)
        self.name = npc_data.get("name", "NPC")
        self.color = tuple(npc_data.get("color", [200, 180, 140]))
        self.dialogue = npc_data.get("dialogue", ["..."])
        self.interact_radius = npc_data.get("interact_radius", 80)
        self.action = npc_data.get("action", None)  # e.g. "skill_tree"
        self.talked = False
        self.indicator_visible = False

    def update(self, player_rect):
        dist = abs(player_rect.centerx - self.rect.centerx) + abs(player_rect.centery - self.rect.centery)
        self.indicator_visible = dist < self.interact_radius

    def can_interact(self, player_rect):
        dist = abs(player_rect.centerx - self.rect.centerx) + abs(player_rect.centery - self.rect.centery)
        return dist < self.interact_radius

    def get_dialogue(self):
        if not self.talked:
            self.talked = True
            return self.dialogue
        # Repeat last line or short version
        if len(self.dialogue) > 1:
            return [self.dialogue[-1]]
        return self.dialogue

    def draw(self, renderer, camera, assets):
        sprite = assets.npc_sprite(self.WIDTH, self.HEIGHT, self.color)
        pos = camera.apply_pos(self.rect.x, self.rect.y)
        renderer.screen.blit(sprite, pos)

        # Name tag
        name_pos = camera.apply_pos(self.rect.centerx, self.rect.top - 20)
        font = pygame.font.SysFont("monospace", 14)
        name_surf = font.render(self.name, True, (220, 220, 180))
        renderer.screen.blit(name_surf, (name_pos[0] - name_surf.get_width() // 2, name_pos[1]))

        # Interact indicator
        if self.indicator_visible:
            ind_pos = camera.apply_pos(self.rect.centerx, self.rect.top - 36)
            font2 = pygame.font.SysFont("monospace", 16, bold=True)
            e_surf = font2.render("[E]", True, (255, 255, 100))
            renderer.screen.blit(e_surf, (ind_pos[0] - e_surf.get_width() // 2, ind_pos[1]))
