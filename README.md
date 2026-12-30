# Fluffy Tree

A leafy green tree, a trimmed hedge and flowering bushes that move in the wind, for [Creeper](https://github.com/SUBACITO/creeper).

**Install:** in Creeper open **Packages**, paste the link of this repository and press **Install**. Then drag a prefab from the
Project panel into the scene: `FluffyTree`, `Hedge`,
`FlowerBushPink` or `FlowerBushWhite`. The wind blows while playing.

**Wind:** select an object and change *Strength*, *Speed*, *Leaf flutter* and *Direction* of **Tree wind** in the Inspector. The script also works on other
models whose foot is at height 0; materials with a cut-out picture count as leaves.

**Shape:** change the numbers at the top of `tools/make-tree.ts` and run `bun tools/make-tree.ts`. A tree has 6,600 triangles.
`Hedge` is a block 1 m long, 0.5 m high and 0.4 m deep. Put them next to each other every metre, for example along a balcony, and they look like one.
It is made by `tools/make-hedge.ts` and has 1,000 triangles.
The flowering bushes are about 1.2 m wide. They are made by `tools/make-flowers.ts` and have 2,700 triangles; another number at the end of `flowerBush(…)` gives another shape.
