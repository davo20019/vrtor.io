// How open each vertex of the body is to the light around it (ambient occlusion), from the parts about it at home.
// Called by surface.mjs; plain C for speed (about 60 million rays).
//   cc -O3 -o ao ao.c -lpthread && ./ao in.bin out.bin
// in:  u32 vertices, u32 triangles; float pos[v][3]; float nor[v][3]; u8 rank[v]; u32 tri[t][3]; u8 trank[t] (255: never
//      hides anything). A vertex is hidden only by triangles of its own rank or lower: ranks are the layers the body
//      peels in (0 skeleton, 1 organs, 2 muscles, 3 skin), so a bone isn't darkened by muscles the Skeleton layer hides.
// out: u8 ao[v], 255 open.
#include <math.h>
#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
typedef unsigned int u32; typedef unsigned char u8;
#define REACH 0.16f       // m: nothing further than this hides anything
#define LIFT 0.0004f      // m: rays start this far off the surface
#define TOUCH 0.004f      // m: a hit this near is another part lying against this one
#define RAYS 64
#define THREADS 8
static u32 nv, nt; static float *P, *N; static u8 *rankv, *trank, *out; static u32 *T;
typedef struct { float lo[3], hi[3]; u32 a, n; u8 rank; } Node;   // n: triangles (leaf), or 0 and a = left child (right = a+1)
static Node *nodes; static u32 nn, *order; static float *cen;
static float dirs[RAYS][3];

static void bounds(Node *k, u32 a, u32 n) {
  for (int c = 0; c < 3; c++) { k->lo[c] = 1e9f; k->hi[c] = -1e9f; }
  k->rank = 255;
  for (u32 i = a; i < a + n; i++) {
    u32 t = order[i];
    if (trank[t] < k->rank) k->rank = trank[t];
    for (int j = 0; j < 3; j++) for (int c = 0; c < 3; c++) {
      float v = P[T[t * 3 + j] * 3 + c];
      if (v < k->lo[c]) k->lo[c] = v;
      if (v > k->hi[c]) k->hi[c] = v;
    }
  }
}
static int axis;
static int cmp(const void *x, const void *y) { float a = cen[*(u32 *)x * 3 + axis], b = cen[*(u32 *)y * 3 + axis]; return (a > b) - (a < b); }
static void build(u32 id, u32 a, u32 n) {
  bounds(&nodes[id], a, n);
  nodes[id].a = a; nodes[id].n = n;
  if (n <= 4) return;
  axis = 0;
  for (int c = 1; c < 3; c++) if (nodes[id].hi[c] - nodes[id].lo[c] > nodes[id].hi[axis] - nodes[id].lo[axis]) axis = c;
  qsort(order + a, n, sizeof(u32), cmp);
  u32 l = nn; nn += 2;
  nodes[id].a = l; nodes[id].n = 0;
  build(l, a, n / 2);
  build(l + 1, a + n / 2, n - n / 2);
}
static float hitTri(const float *o, const float *d, u32 t, float best) {
  const float *a = P + T[t * 3] * 3, *b = P + T[t * 3 + 1] * 3, *c = P + T[t * 3 + 2] * 3;
  float e1[3], e2[3], p[3], s[3], q[3];
  for (int k = 0; k < 3; k++) { e1[k] = b[k] - a[k]; e2[k] = c[k] - a[k]; s[k] = o[k] - a[k]; }
  p[0] = d[1] * e2[2] - d[2] * e2[1]; p[1] = d[2] * e2[0] - d[0] * e2[2]; p[2] = d[0] * e2[1] - d[1] * e2[0];
  float det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
  if (fabsf(det) < 1e-14f) return best;
  float inv = 1 / det, u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) * inv;
  if (u < 0 || u > 1) return best;
  q[0] = s[1] * e1[2] - s[2] * e1[1]; q[1] = s[2] * e1[0] - s[0] * e1[2]; q[2] = s[0] * e1[1] - s[1] * e1[0];
  float v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) * inv;
  if (v < 0 || u + v > 1) return best;
  float h = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) * inv;
  return h > 0 && h < best ? h : best;
}
static float trace(const float *o, const float *d, u8 rank) {
  float best = REACH, inv[3];
  for (int c = 0; c < 3; c++) inv[c] = 1 / (fabsf(d[c]) < 1e-9f ? 1e-9f : d[c]);
  u32 st[96]; int sp = 0; st[sp++] = 0;
  while (sp) {
    Node *k = &nodes[st[--sp]];
    if (k->rank > rank) continue;
    float t0 = 0, t1 = best;
    for (int c = 0; c < 3; c++) {
      float a = (k->lo[c] - o[c]) * inv[c], b = (k->hi[c] - o[c]) * inv[c];
      if (a > b) { float x = a; a = b; b = x; }
      if (a > t0) t0 = a;
      if (b < t1) t1 = b;
    }
    if (t0 > t1) continue;
    if (k->n) { for (u32 i = 0; i < k->n; i++) { u32 t = order[k->a + i]; if (trank[t] <= rank) best = hitTri(o, d, t, best); } }
    else { st[sp++] = k->a; st[sp++] = k->a + 1; }
  }
  return best;
}
static void *work(void *arg) {
  for (u32 i = (u32)(size_t)arg; i < nv; i += THREADS) {
    float *n = N + i * 3, o[3], t[3], b[3];
    float h[3] = { fabsf(n[1]) < 0.9f ? 0 : 1, fabsf(n[1]) < 0.9f ? 1 : 0, 0 };
    t[0] = n[1] * h[2] - n[2] * h[1]; t[1] = n[2] * h[0] - n[0] * h[2]; t[2] = n[0] * h[1] - n[1] * h[0];
    float l = sqrtf(t[0] * t[0] + t[1] * t[1] + t[2] * t[2]) + 1e-12f;
    for (int c = 0; c < 3; c++) { t[c] /= l; o[c] = P[i * 3 + c] + n[c] * LIFT; }
    b[0] = n[1] * t[2] - n[2] * t[1]; b[1] = n[2] * t[0] - n[0] * t[2]; b[2] = n[0] * t[1] - n[1] * t[0];
    float occ = 0, touch = 0;
    for (int r = 0; r < RAYS; r++) {
      float d[3];
      for (int c = 0; c < 3; c++) d[c] = t[c] * dirs[r][0] + b[c] * dirs[r][1] + n[c] * dirs[r][2];
      float s = trace(o, d, rankv[i]);
      if (s < REACH) { float w = 1 - s / REACH; occ += w; }
      if (s < TOUCH) touch++;
    }
    float ao = 1 - occ / RAYS;
    // A face another part lies against is never seen until that part is taken off; then it should look like any
    // other face, not black: it counts as open.
    float k = (touch / RAYS - 0.6f) / 0.3f;
    k = k < 0 ? 0 : k > 1 ? 1 : k;
    ao += (0.72f - ao) * k * (ao < 0.72f);
    out[i] = (u8)lroundf(255 * (ao < 0 ? 0 : ao > 1 ? 1 : ao));
  }
  return 0;
}
int main(int argc, char **argv) {
  FILE *f = fopen(argv[1], "rb");
  if (!f || fread(&nv, 4, 1, f) != 1 || fread(&nt, 4, 1, f) != 1) return 1;
  P = malloc(nv * 12); N = malloc(nv * 12); rankv = malloc(nv); T = malloc(nt * 12); trank = malloc(nt); out = malloc(nv);
  if (fread(P, 12, nv, f) != nv || fread(N, 12, nv, f) != nv || fread(rankv, 1, nv, f) != nv || fread(T, 12, nt, f) != nt || fread(trank, 1, nt, f) != nt) return 2;
  fclose(f);
  order = malloc(nt * 4); cen = malloc(nt * 12); nodes = malloc(sizeof(Node) * (nt * 2 + 2));
  u32 m = 0;
  for (u32 t = 0; t < nt; t++) {
    for (int c = 0; c < 3; c++) cen[t * 3 + c] = (P[T[t * 3] * 3 + c] + P[T[t * 3 + 1] * 3 + c] + P[T[t * 3 + 2] * 3 + c]) / 3;
    if (trank[t] != 255) order[m++] = t;
  }
  nn = 1; build(0, 0, m);
  for (int r = 0; r < RAYS; r++) {      // cosine-weighted, a Fibonacci spiral
    float u = (r + 0.5f) / RAYS, a = r * 2.39996323f, s = sqrtf(u);
    dirs[r][0] = s * cosf(a); dirs[r][1] = s * sinf(a); dirs[r][2] = sqrtf(1 - u);
  }
  pthread_t th[THREADS];
  for (size_t i = 0; i < THREADS; i++) pthread_create(&th[i], 0, work, (void *)i);
  for (int i = 0; i < THREADS; i++) pthread_join(th[i], 0);
  f = fopen(argv[2], "wb"); fwrite(out, 1, nv, f); fclose(f);
  return 0;
}
