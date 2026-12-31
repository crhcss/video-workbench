/** 在线预览：加载与成片相同的画面编排脚本。 */
import { buildStageHtml } from './shared/stage.js';
import { BGMS, defaultRead } from './shared/samples.js';

window.buildHostedStageHtml = buildStageHtml;
window.hostedBgmFiles = BGMS.map((item) => item.file);
window.hostedDefaultRead = defaultRead;
window.dispatchEvent(new Event('hosted-stage-ready'));
