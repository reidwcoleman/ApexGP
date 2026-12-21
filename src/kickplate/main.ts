import { Stage } from './stage.ts';

const stage = new Stage(document.getElementById('gl') as HTMLCanvasElement);
const bar = document.getElementById('lbar')!, load = document.getElementById('loading')!;
void stage.load((f) => (bar.style.transform = `scaleX(${f})`)).then(() => {
  load.classList.add('done');
  stage.cam.position.set(11, 1.6, 2.4);
  stage.cam.rotation.set(0, Math.PI, 0, 'YXZ');
  const loop = () => {
    stage.render();
    requestAnimationFrame(loop);
  };
  loop();
  (window as unknown as { __kp: unknown }).__kp = { stage };
});
