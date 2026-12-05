---
key: genai
title: Generative models for process–structure–property
lede: Learning how processing shapes microstructure and texture, and sampling new ones on demand.
figures:
  - src: texflow.png
    caption: "TexFlow: a conditional normalizing flow that learns crystallographic texture directly on the rotation manifold SO(3) (Gowtham et al., 2026)."
  - src: ccdm_GA.png
    caption: Continuous conditional diffusion model generating steel microstructures across a continuous range of Mn content (Ramgopal et al., 2026).
  - src: gan.jpg
    caption: StyleGAN2-ADA for titanium alloy microstructures from limited data, checked with statistical, morphometric and dimensionality-reduction metrics (Gowtham et al., 2023).
  - src: vae.jpg
    caption: Variational autoencoder fingerprints of titanium microstructures, used to predict microstructural features (White et al., 2024).
---
Microstructures are random, so the right object to learn is a *distribution*
of microstructures conditioned on how the material was made. I build
generative models (GANs, diffusion models and normalizing flows) that
learn these process–structure linkages from small datasets, and couple them
to surrogate property models for inverse design and synthetic data.

- **Texture on SO(3).** TexFlow learns orientation distributions directly on
  the rotation manifold with a conditional normalizing flow, and is evaluated
  with pole figures, ODF sections and Hopf-fibration views on EBSD
  (Ti-6Al-4V) and CPFEM (FCC copper) data.
- **Continuous conditioning.** A diffusion model generates low-carbon steel
  microstructures over a continuous range of Mn content, using a vicinal loss
  so sparse conditions borrow strength from their neighbours.
- **Small-data generation.** StyleGAN2-ADA and VAE latent spaces for
  titanium microstructures, validated with morphometric descriptors and
  two-point statistics.
