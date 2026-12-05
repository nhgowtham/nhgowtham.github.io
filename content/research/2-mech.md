---
key: mech
title: Mechanics-driven design and biomechanics
lede: Fast surrogates for finite-element analysis, and generative design against mechanical targets.
figures:
  - src: biomech1.jpg
    caption: Machine-learning surrogate predicting bone strain around acetabular implants from bone condition, subject weight and implant design, trained on finite-element simulations of walking gait (Gowtham and Basu, 2024).
---
Finite-element models are accurate but slow. Trained on more than 10,000
parametric FE simulations of a hip-joint acetabulum, machine-learning
surrogates (best: random forests, R² ≈ 0.97–0.99) predict bone strain across
implant designs, materials and loading in seconds instead of hours, opening
the door to design optimisation and patient-specific evaluation.

The same idea carries over to materials: mechanics-informed generative design
of architectures that meet mechanical targets before anything is fabricated,
using inverse design and multiscale surrogate models.
