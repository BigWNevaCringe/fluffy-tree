# Fluffy Tree

A leafy green tree that moves in the wind, for [Creeper](https://github.com/SUBACITO/creeper).

**Install:** in Creeper open **Packages**, paste the link of this repository and press **Install**. Then drag the prefab `FluffyTree` from the
Project panel into the scene. The wind blows while playing.

**Wind:** select the tree and change *Strength*, *Speed*, *Leaf flutter* and *Direction* of **Tree wind** in the Inspector. The script also works on other
models whose foot is at height 0; materials with a cut-out picture count as leaves.

**Shape:** change the numbers at the top of `tools/make-tree.ts` and run `bun tools/make-tree.ts`. A tree has 6,600 triangles.
