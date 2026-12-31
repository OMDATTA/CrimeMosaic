"""Small fixed-origin LSTM baseline, trained on 2022 only with full-batch Adam."""

import numpy as np


def recurrent(y, horizon):
    train = y[:365].astype(float)
    centre, spread = train.mean(), train.std()
    if spread == 0:
        raise ValueError("Constant training series")
    normalized = (y - centre) / spread
    # Fourteen daily observations precede each forecast.
    features = np.lib.stride_tricks.sliding_window_view(normalized, 14)
    target = np.convolve(normalized[:365], np.ones(horizon) / horizon, "valid")[
        14:, None
    ]
    x = features[: len(target)]
    rng = np.random.default_rng(42)
    width = 8
    params = [
        rng.normal(0, 0.28, (width + 1, width * 4)),
        np.zeros(width * 4),
        rng.normal(0, 0.25, (width, 1)),
        np.zeros(1),
    ]
    W, b, V, c = params
    b[width : 2 * width] = 1

    def forward(seq):
        h = np.zeros((len(seq), width))
        state = np.zeros_like(h)
        cache = []
        for a in seq.T:
            z = np.column_stack([a, h])
            t = z @ W + b
            i, f, o = np.split(
                1 / (1 + np.exp(-np.clip(t[:, : 3 * width], -40, 40))), 3, axis=1
            )
            g = np.tanh(t[:, 3 * width :])
            last = state
            state = f * last + i * g
            u = np.tanh(state)
            h = o * u
            cache.append((z, i, f, o, g, u, last))
        return h @ V + c, h, cache

    m = [np.zeros_like(p) for p in params]
    v = [np.zeros_like(p) for p in params]
    for step in range(1, 61):
        pred, h, cache = forward(x)
        dy = 2 * (pred - target) / len(target)
        dh = dy @ V.T
        ds = np.zeros_like(dh)
        grads = [np.zeros_like(W), np.zeros_like(b), h.T @ dy, dy.sum(0)]
        for z, i, f, o, g, u, last in reversed(cache):
            ds = ds + dh * o * (1 - u * u)
            dt = np.column_stack(
                [
                    ds * g * i * (1 - i),
                    ds * last * f * (1 - f),
                    dh * u * o * (1 - o),
                    ds * i * (1 - g * g),
                ]
            )
            grads[0] += z.T @ dt
            grads[1] += dt.sum(0)
            dh = (dt @ W.T)[:, 1:]
            ds = ds * f
        for j, gradient in enumerate(grads):
            m[j] = 0.9 * m[j] + 0.1 * gradient
            v[j] = 0.999 * v[j] + 0.001 * gradient**2
            params[j] -= (
                0.01
                * m[j]
                / (1 - 0.9**step)
                / (np.sqrt(v[j] / (1 - 0.999**step)) + 1e-8)
            )

    def predict(i):
        if i < 365:
            raise ValueError("Overlap with training")
        estimate = forward(features[i - 14 : i - 13])[0][0, 0] * spread + centre
        return max(0, round(float(horizon * estimate)))

    return predict
