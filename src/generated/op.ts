/**
 * src/generated/op.ts
 *
 * Op<I,O> and Intent<P> classes used by the generated catalog.
 * Structurally compatible with KitEngine's EmOp<I,O> interface.
 */

export class Op<I, O> {
  readonly name: string;
  readonly __i?: I;
  readonly __o?: O;
  constructor(name: string) {
    this.name = name;
  }
}

export class Intent<P> {
  readonly name: string;
  readonly __p?: P;
  constructor(name: string) {
    this.name = name;
  }
}
