---
key: am
title: Additive manufacturing
lede: Data-driven process maps for metal 3D printing.
figures:
  - src: ml_am.jpg
    caption: Melt-pool geometry prediction for directed energy deposition of SS316L with linear regression, Gaussian process regression and gradient boosting (Gowtham et al., 2025).
---
In directed energy deposition (DED), laser power, scan speed and feed rate
decide the width, depth and height of the melt pool. Using experimental
single-track data for SS316L, I compared machine-learning models for this
mapping; Gaussian process regression performs best when data is limited and
also reports its uncertainty, which makes it a practical decision aid where
physics-based models are expensive.

Longer term, I am interested in closed-loop, sensor-driven control of DED and
laser powder bed fusion for functionally graded materials.
