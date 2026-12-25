import assert from 'node:assert/strict';
import test from 'node:test';
import { linkResolver, suggestMain } from './links.mjs';

test('裸目标、双链、表格别名和块锚点都返回原始文件名', () => {
  const file = '资料 区/中文 版本 2.0.MD';
  const resolve = linkResolver([file, '指南.Markdown', '其他/记录.TXT'], '首页.md');
  for (const ref of [file, '中文 版本 2.0', '  资料 区/中文 版本 2.0.md#小节|显示名 ',
    '[[ 中文 版本 2.0 #^abc|名字 ]]', '[[中文 版本 2.0\\|名字]]', '![[中文 版本 2.0|嵌入]]']) {
    assert.equal(resolve(ref), file, ref);
  }
  assert.equal(resolve('指南'), '指南.Markdown');
  assert.equal(resolve('记录.txt'), '其他/记录.TXT');
  assert.equal(resolve('记录'), '其他/记录.TXT');
});

test('先查当前目录，再查库根，最后才按唯一短名匹配；带目录时不猜短名', () => {
  const resolve = linkResolver(['甲/入口.md', '甲/本地.md', '本地.md', '乙/本地.md',
    '乙/全局.md', '丙/全局.md', '全局.md', '乙/唯一.md', '甲/子/内容.md'], '甲/入口.md');
  assert.equal(resolve('本地'), '甲/本地.md');
  assert.equal(resolve('全局'), '全局.md');
  assert.equal(resolve('唯一'), '乙/唯一.md');
  assert.equal(resolve('丙/全局'), '丙/全局.md');
  assert.equal(resolve('子/内容'), '甲/子/内容.md');
  assert.equal(resolve('不存在/唯一'), null);
});

test('显式相对路径严格从当前目录出发，不回退、不越界', () => {
  const resolve = linkResolver(['入口.md', '甲/入口.md', '甲/乙/入口.md', '丙/另一个.md', '首页.md'], '甲/乙/入口.md');
  assert.equal(resolve('./入口'), '甲/乙/入口.md');
  assert.equal(resolve('../入口'), '甲/入口.md');
  assert.equal(resolve('../../入口.md'), '入口.md');
  assert.equal(resolve('[[../../丙/./另一个#标题|点此]]'), '丙/另一个.md');
  for (const ref of ['./首页', '../另一个', '../../../入口', '子/../../../../入口', '../../..', '入口/', '.', '..']) {
    assert.equal(resolve(ref), null, ref);
  }
  assert.equal(linkResolver(['首页.md'], '首页.md')('../首页'), null);
});

test('大小写精确匹配优先；同级重名、扩展名冲突和大小写歧义不降级猜测', () => {
  const files = ['A/Note.md', 'A/note.md', 'NOTE.md', 'A/手册.md', 'A/手册.txt', '手册.md',
    'B/同名.md', 'C/同名.md', 'C/文档.txt.md', 'C/文档.txt'];
  const resolve = linkResolver(files, 'A/入口.md');
  assert.equal(resolve('Note'), 'A/Note.md');
  assert.equal(resolve('note.md'), 'A/note.md');
  assert.equal(resolve('NOTE'), null);
  assert.equal(resolve('手册'), null);
  assert.equal(resolve('手册.txt'), 'A/手册.txt');
  assert.equal(resolve('同名.md'), null);
  assert.equal(resolve('b/同名.MD'), 'B/同名.md');
  assert.equal(resolve('文档.txt'), 'C/文档.txt');
  assert.equal(resolve('文档.txt.md'), 'C/文档.txt.md');
});

test('拒绝外部地址、绝对路径、空目标和损坏的引用，不解码、不访问外部资源', () => {
  const resolve = linkResolver(['目标.md', '甲/目标.md', '有 空格.md'], '甲/入口.md');
  for (const ref of [undefined, null, {}, '', ' ', '[[]]', '[[#标题]]', '|目标', '[[目标', '[[目标|别名]] [[其他]]',
    '/目标', '//主机/目标', 'C:/目标', 'C:\\目标', '..\\目标', '\\\\主机\\目标', '甲//目标',
    'https://站点/目标', 'file:///目标', 'javascript:目标', 'obsidian://open?file=目标',
    '目标\0', '目标\n', '目标?参数', '%2e%2e/目标', '有%20空格', '未扫描']) {
    assert.equal(resolve(ref), null, String(ref));
  }
  assert.equal(linkResolver([], '入口.md')('目标'), null);
});

test('同一笔记的多次解析不重复扫描清单', () => {
  const files = Array.from({ length: 3000 }, (_, i) => `子目录/笔记${i}.md`);
  const { proxy, revoke } = Proxy.revocable(files, {});
  const resolve = linkResolver(proxy, '首页.md');
  revoke();
  for (let i = 0; i < files.length; i++) assert.equal(resolve(`笔记${i}`), files[i]);
});

test('建议主文件：库根同名、README、index、扫描首篇、空串；兼容两种路径分隔符', () => {
  const files = Object.freeze(['其他/笔记.md', 'INDEX.MD', 'ReadMe.md', 'My 笔记.MD']);
  assert.equal(suggestMain('D:\\工作\\My 笔记\\', files), 'My 笔记.MD');
  assert.equal(suggestMain('/home/My 笔记/', files), 'My 笔记.MD');
  assert.equal(suggestMain('/home/项目', files), 'ReadMe.md');
  assert.equal(suggestMain('/home/项目', ['其他/README.md', 'INDEX.MD']), 'INDEX.MD');
  assert.equal(suggestMain('/home/项目', ['其他/文档.md', '其他/项目.md']), '其他/文档.md');
  assert.equal(suggestMain('/home/项目', []), '');
});
