import pygame


class Physics:
    """Utility for AABB collision checks and physics constants."""
    TILE_SIZE = 40

    @staticmethod
    def aabb_overlap(a, b):
        return (a.right > b.left and a.left < b.right and
                a.bottom > b.top and a.top < b.bottom)

    @staticmethod
    def resolve_overlap(mover_rect, static_rect, vx, vy):
        """Returns corrected position and whether grounded."""
        overlap_x = min(mover_rect.right - static_rect.left, static_rect.right - mover_rect.left)
        overlap_y = min(mover_rect.bottom - static_rect.top, static_rect.bottom - mover_rect.top)

        if overlap_x < overlap_y:
            if vx > 0:
                mover_rect.right = static_rect.left
            else:
                mover_rect.left = static_rect.right
        else:
            if vy > 0:
                mover_rect.bottom = static_rect.top
                return True  # grounded
            else:
                mover_rect.top = static_rect.bottom
        return False

    @staticmethod
    def point_in_rect(px, py, rect):
        return rect.left <= px <= rect.right and rect.top <= py <= rect.bottom
