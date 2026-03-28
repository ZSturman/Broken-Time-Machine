#!/usr/bin/env python3
"""Broken Time Machine - A 2D side-scrolling creature collection platformer."""

import pygame
import sys
from engine.game import Game

SCREEN_WIDTH = 1280
SCREEN_HEIGHT = 720
FPS = 60
TITLE = "Broken Time Machine"


def main():
    pygame.init()
    pygame.mixer.init()
    screen = pygame.display.set_mode((SCREEN_WIDTH, SCREEN_HEIGHT))
    pygame.display.set_caption(TITLE)
    clock = pygame.time.Clock()

    game = Game(screen, clock, FPS)
    game.run()

    pygame.quit()
    sys.exit()


if __name__ == "__main__":
    main()
