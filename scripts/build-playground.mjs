import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises';
import path from 'node:path';

// 只发布交互稿运行所需的文件。截图、验收文档和开发记录保留在仓库内。
export async function buildPlayground(root, output) {
  const source = path.join(root,'docs/design');
  const target = path.join(output,'design');
  await mkdir(path.join(target,'generated'),{recursive:true});
  await mkdir(path.join(target,'windows'),{recursive:true});
  for (const file of ['board.css','board.js','windows/board.js','generated/ThirdPartyLicenses.txt']) {
    await copyFile(path.join(source,file),path.join(target,file));
  }
  for (const file of ['playground.css','playground.js']) {
    await copyFile(path.join(root,'Website',file),path.join(target,file));
  }

  // 内嵌编辑器以画板为基准解析相对路径，纸张和字体共用官网试写区的资源。
  for (const file of ['generated/editor.js','generated/windows-editor.js']) {
    const script = (await readFile(path.join(source,file),'utf8')).replaceAll('../../Web/assets/','../demo/assets/');
    await writeFile(path.join(target,file),script);
  }

  const html = (await readFile(path.join(source,'index.html'),'utf8'))
    .replaceAll('../../Website/assets/','../assets/')
    .replaceAll('桌面便签设计稿','交互画板')
    .replace('</head>','  <link rel="stylesheet" href="playground.css">\n  <script defer src="playground.js"></script>\n</head>')
    .replace(/<span>Mac 设计基准 .*?<\/span>/,'<span hidden></span>')
    .replace('<button id="reset">','<a id="home" href="../index.html">返回官网</a><button id="reset">')
    .replace('<div class="tools">',`<div class="tools">
      <div id="view" role="group" aria-label="画板视图">
        <button aria-pressed="true">操作体验</button><button aria-pressed="false">设计标注</button>
      </div>`)
    .replace('<div id="status">','<div id="status" data-notice="网页演示 · 刷新或切换平台会重置样例">')
    .replace('<body>','<body class="experience">');
  if (html.includes('设计基准') || !html.includes('id="view"')) throw Error('请同步官网交互画板模板');
  await writeFile(path.join(target,'index.html'),html);
}
