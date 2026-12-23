import { growMangrove, type Mangrove } from './mangrove';
import { spellLetters } from './raft';

export interface Seeds {
  leaves: number;
  afloat: number;
}

export interface Grown {
  tree: Mangrove;
  letters: Float32Array[];
}

const port = self as unknown as {
  onmessage: (event: MessageEvent<Seeds>) => void;
  postMessage: (grown: Grown, transfer: Transferable[]) => void;
};

port.onmessage = ({ data }) => {
  const tree = growMangrove(data.leaves);
  const letters = spellLetters(data.afloat);
  const { wood, faces, leaves, buds } = tree;
  port.postMessage(
    { tree, letters },
    [wood, faces, leaves, buds, ...letters].map(({ buffer }) => buffer),
  );
};
