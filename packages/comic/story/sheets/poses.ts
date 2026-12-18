import { POSES, type Comic, type Element, type Panel } from '../../src/index';

const poseRows: Panel[][] = [];
for (let i = 0; i < POSES.length; i += 6) {
  poseRows.push(
    POSES.slice(i, i + 6).map((pose): Panel => ({
      elements: [
        { type: 'figure', x: 0.5, pose, facing: 'right', y: 0.86 },
        { type: 'text', x: 0.5, y: 0.08, text: pose, size: 7 },
      ],
    })),
  );
}

const convo: Element[] = [
  { type: 'figure', id: 'a', x: 0.3, pose: 'talk', facing: 'right' },
  { type: 'figure', id: 'b', x: 0.72, pose: 'stand', facing: 'left', look: { hair: 'long' } },
  { type: 'say', who: 'a', text: 'Mom, can I go online?' },
  { type: 'say', who: 'b', text: 'Okay, but only for a little bit.' },
  { type: 'say', who: 'b', text: 'I need the phone soon.' },
];

const comic: Comic = {
  title: 'Pose sheet',
  rows: [
    ...poseRows.map((panels) => ({ h: 130, panels })),
    {
      h: 180,
      panels: [
        { elements: convo },
        {
          elements: [
            { type: 'figure', id: 'kid', x: 0.32, pose: 'type', facing: 'right', desk: 'crt' },
            { type: 'say', who: 'kid.computer', style: 'electronic', text: 'Beep beep beeeep *kshhhh*' },
          ],
        },
        {
          elements: [
            { type: 'figure', id: 'sal', x: 0.3, pose: 'type', facing: 'right', desk: 'monitor', look: { hair: 'short' } },
            { type: 'say', who: 'sal', text: 'Okay. One more prompt.' },
          ],
        },
        {
          elements: [
            { type: 'figure', id: 's', x: 0.35, pose: 'sit', facing: 'right', desk: 'laptop', look: { hair: 'messy' } },
            { type: 'say', who: 's', style: 'thought', text: 'Is it 2:30am?' },
          ],
        },
      ],
    },
    {
      h: 150,
      panels: ['none', 'short', 'messy', 'spiky', 'long', 'bob', 'ponytail', 'bun', 'curly', 'old'].map((hair) => ({
        elements: [{ type: 'figure', x: 0.5, pose: 'stand', facing: 'right', scale: 1.5, y: 0.97, look: { hair } } as Element],
      })) as Panel[],
    },
    {
      h: 150,
      panels: ['cap', 'beanie', 'tophat', 'party', 'crown', 'renaissance', 'grad', 'hardhat', 'headphones', 'wizard', 'santa'].map((hat) => ({
        elements: [{ type: 'figure', x: 0.5, pose: 'stand', facing: 'left', scale: 1.5, y: 0.97, look: { hat, beard: hat === 'renaissance' } } as Element],
      })) as Panel[],
    },
  ],
};
export default comic;
