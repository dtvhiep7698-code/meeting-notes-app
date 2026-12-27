from pathlib import Path

import numpy as np
from scipy.cluster.hierarchy import fcluster, linkage
from scipy.linalg import eigh
from scipy.special import logsumexp, softmax

MERGE_DISTANCE = 0.6
ACOUSTIC_SCALE, SPEAKER_SCALE = 0.07, 0.8
MAX_ITERATIONS = 20
INITIAL_SMOOTHING = 7.0
SMALLEST_SHARE = 1e-7


def _normalized(vectors: np.ndarray) -> np.ndarray:
    return vectors / np.linalg.norm(vectors, axis=1, keepdims=True)


class VoiceSpace:
    def __init__(self, directory: Path):
        transform, plda = np.load(directory / "xvec_transform.npz"), np.load(directory / "plda.npz")
        self._first_mean, self._second_mean, self._projection = transform["mean1"], transform["mean2"], transform["lda"]
        self._mean = plda["mu"]
        within = np.linalg.inv(plda["tr"].T @ plda["tr"])
        between = np.linalg.inv((plda["tr"].T / plda["psi"]) @ plda["tr"])
        variances, vectors = eigh(between, within)
        self.variances = variances[::-1]
        self._rotation = vectors.T[::-1]

    def project(self, embeddings: np.ndarray) -> np.ndarray:
        wide, narrow = self._projection.shape
        reduced = np.sqrt(wide) * _normalized(embeddings - self._first_mean) @ self._projection - self._second_mean
        return (np.sqrt(narrow) * _normalized(reduced) - self._mean) @ self._rotation.T


def _refine(points: np.ndarray, variances: np.ndarray, labels: np.ndarray) -> np.ndarray:
    count = labels.max() + 1
    shares = softmax(np.eye(count)[labels] * INITIAL_SMOOTHING, axis=1)
    weights = np.full(count, 1.0 / count)
    constant = -0.5 * (np.sum(points**2, axis=1, keepdims=True) + points.shape[1] * np.log(2 * np.pi))
    scaled = points * np.sqrt(variances)
    ratio = ACOUSTIC_SCALE / SPEAKER_SCALE
    previous = -np.inf
    for _ in range(MAX_ITERATIONS):
        spread = 1.0 / (1.0 + ratio * shares.sum(axis=0)[:, None] * variances)
        centers = ratio * spread * (shares.T @ scaled)
        likelihood = ACOUSTIC_SCALE * (scaled @ centers.T - 0.5 * (spread + centers**2) @ variances + constant)
        joint = likelihood + np.log(weights + 1e-8)
        total = logsumexp(joint, axis=1)
        shares = np.exp(joint - total[:, None])
        weights = shares.sum(axis=0) / shares.sum()
        bound = total.sum() + SPEAKER_SCALE * 0.5 * np.sum(np.log(spread) - spread - centers**2 + 1)
        if bound - previous < 1e-4:
            break
        previous = bound
    return shares[:, weights > SMALLEST_SHARE]


def find_centers(embeddings: np.ndarray, space: VoiceSpace, speaker_count: int | None) -> np.ndarray:
    if len(embeddings) < 2 or speaker_count == 1:
        return embeddings.mean(axis=0, keepdims=True)
    directions = _normalized(embeddings)
    tree = linkage(directions, method="centroid", metric="euclidean")
    labels = np.unique(fcluster(tree, MERGE_DISTANCE, criterion="distance"), return_inverse=True)[1]
    shares = _refine(space.project(embeddings), space.variances, labels)
    if speaker_count is not None and shares.shape[1] != speaker_count and len(embeddings) > speaker_count:
        labels = fcluster(linkage(directions, method="ward"), speaker_count, criterion="maxclust") - 1
        shares = np.eye(labels.max() + 1)[labels]
    return shares.T @ embeddings / shares.sum(axis=0)[:, None]
