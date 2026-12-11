# AI foundations (`vrtor.io/aif/`)

What's inside the AI behind chatbots, in two chapters on one stage: a round floor of dark stone over
still water at night. Real things (fruit, a walnut table, brass dials) stand in warm lamplight;
everything the machine sees or works out is light. `vrtor.io/ai`, `/ml`, `/machine-learning` and
`/ai-foundations` redirect here.

## How a machine learns (steps 1 to 5)

One running example: sorting apples and oranges. All the math is in `apps/aif/src/model.js`.

1. **Data**: sort 16 real-size fruit into two baskets. Each becomes a dot on the board: size across,
   colour (hue) up. Wrong labels are kept, so the machine learns your mistakes too.
2. **A neuron**: two dials, `size × w1 + colour × w2`, above 0 orange. No bias: the inputs are centred
   on the first fruit, so two dials are enough. The board rings each fruit it gets wrong.
3. **Error**: a column filled with the average cross-entropy (plus a small 0.02 weight penalty, so the
   lowest point is on the table); a green ring marks the lowest reachable error.
4. **Learning**: the real error landscape of those two dials. Only its height is squeezed, by
   `1 - exp(-loss / 1.2)`. Gradient descent rolls the ball down with small, good or too big steps and
   optional momentum. Grab the ball, or click the ground, to drop it anywhere.
5. **A network**: green apples put apples on both sides of the oranges, so one line can't part them. A
   2-H-1 sigmoid network (H = 1 to 6, Adam) learns a band.

## Inside a language model (steps 6 to 13)

A real transformer runs in the browser (`src/transformer.js`): GPT-2's design with 48 numbers a word, 3
layers of 4 heads and 192 ReLU neurons, 97,392 dials in all. It knows 219 whole words plus a start
marker. Changing a word, switching a head off or turning the temperature runs all of it again.

6. **The next word**, 7. **Numbers** (embeddings), 8. **Meaning** (the map of words: t-SNE in three
   dimensions, with lines to the nearest in all 48), 9. **Attention**, 10. **Neurons**, 11. **Layers**
   (the logit lens), 12. **Chance** (temperature), 13. **Practice** (the model as it was after 0, 30,
   100, 300, 1,000, 3,000 and 9,000 rounds).

What the cards say about particular heads and layers is true of the shipped weights, so retraining
means checking it again (`test/transformer.test.mjs` checks the one about layer 2, head 4).

## Making the model

Its stories are our own: `assets-src/ai/stories.py` writes them from rules, with a random seed. Nothing
is downloaded. Needs PyTorch, numpy and scikit-learn.

```bash
cd assets-src/ai
python3 train.py    # out/: checkpoints and the error's log (not in git)
python3 export.py   # apps/aif/public/model/ and apps/aif/test/expected.json
```

`npm test -w @vrtor/aif` checks both chapters' math, the transformer against PyTorch's own answers.
`?step=1..14` opens a step; `?xrdebug` exposes `window.aif`. Never more than 34 draw calls. Still to
check on a headset: grab reach on the dials, ball and fruit, where the card stands, and frame rate.
