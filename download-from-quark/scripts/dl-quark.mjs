#!/usr/bin/env node

import { createHash } from "node:crypto";
import { createReadStream, createWriteStream, mkdirSync, renameSync, statSync, unlinkSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const usage = `用法:
  node scripts/dl-quark.mjs <分享URL> [--name 文件名] [--out 路径] [--list]

示例:
  node scripts/dl-quark.mjs 'https://pan.quark.cn/s/xxx#/list/share/yyy' --name okraTv.apk
`;

function die(message) {
  console.error(`错误: ${message}`);
  process.exit(1);
}

function argsOf(argv) {
  const args = { list: false };
  for (let i = 0; i < argv.length; i += 1) {
    const value = argv[i];
    if (value === "--list") args.list = true;
    else if (value === "--name" || value === "--out") args[value.slice(2)] = argv[++i];
    else if (!args.url) args.url = value;
    else die(`未知参数: ${value}`);
  }
  return args;
}

async function json(url, options = {}) {
  const response = await fetch(url, options);
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.code) die(`${response.status} ${body.message || "夸克接口失败"}`);
  return body;
}

function cookieFrom(response) {
  const values = response.headers.getSetCookie?.() || response.headers.get("set-cookie")?.split(/,(?=\s*[^;=]+=[^;]+)/) || [];
  return values.map((item) => item.split(";", 1)[0]).join("; ");
}

async function main() {
  const args = argsOf(process.argv.slice(2));
  if (!args.url) {
    console.error(usage);
    process.exit(2);
  }

  const shareUrl = new URL(args.url);
  const pwdId = shareUrl.pathname.split("/").filter(Boolean).at(-1);
  const hash = decodeURIComponent(shareUrl.hash);
  const dirFid = hash.match(/^#\/list\/share(?:\/([^/?#]+))?/)?.[1] || "0";
  if (!pwdId) die("无法从 URL 解析分享 ID");

  const token = await json("https://drive-h.quark.cn/1/clouddrive/share/sharepage/token?pr=ucpro&fr=pc", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://pan.quark.cn", Referer: "https://pan.quark.cn/" },
    body: JSON.stringify({ pwd_id: pwdId, passcode: "", support_visit_limit_private_share: true }),
  });
  const stoken = token.data?.stoken;
  if (!stoken) die("分享链接需要提取码或已失效");

  const detailUrl = new URL("https://drive-h.quark.cn/1/clouddrive/share/sharepage/detail");
  Object.entries({ pr: "ucpro", fr: "pc", ver: "2", pwd_id: pwdId, stoken, pdir_fid: dirFid, force: "0", _page: "1", _size: "100", _fetch_total: "1" }).forEach(([key, value]) => detailUrl.searchParams.set(key, value));
  const detail = await json(detailUrl, { headers: { Referer: "https://pan.quark.cn/" } });
  const files = detail.data?.list || [];
  if (args.list) {
    files.forEach((file) => console.log(`${file.file_name}\t${file.size || 0}\t${file.dir ? "目录" : "文件"}`));
    return;
  }

  const wanted = args.name?.toLowerCase();
  const matches = files.filter((file) => !file.dir && (!wanted || file.file_name.toLowerCase() === wanted));
  if (matches.length !== 1) die(wanted ? `未唯一匹配文件: ${args.name}，请先使用 --list` : "文件不唯一，请使用 --name");
  const file = matches[0];

  const downloadResponse = await fetch("https://drive-pc.quark.cn/1/clouddrive/file/download?pr=ucpro&fr=pc", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://pan.quark.cn", Referer: "https://pan.quark.cn/" },
    body: JSON.stringify({ fids: [file.fid], pwd_id: pwdId, stoken, fids_token: [file.share_fid_token] }),
  });
  const download = await downloadResponse.json().catch(() => ({}));
  if (!downloadResponse.ok || download.code || !download.data?.[0]?.download_url) die(download.message || "无法生成下载地址");
  const item = download.data[0];
  const response = await fetch(item.download_url, { headers: { Cookie: cookieFrom(downloadResponse), Referer: "https://pan.quark.cn/" } });
  if (!response.ok || !response.body) die(`下载失败: HTTP ${response.status}`);

  const output = resolve(args.out || file.file_name);
  mkdirSync(dirname(output), { recursive: true });
  const partial = `${output}.part`;
  try {
    await pipeline(Readable.fromWeb(response.body), createWriteStream(partial));
    renameSync(partial, output);
  } catch (error) {
    try { unlinkSync(partial); } catch {}
    throw error;
  }

  const actualSize = statSync(output).size;
  if (actualSize !== item.size) die(`大小校验失败: 实际 ${actualSize}，预期 ${item.size}`);
  const hashValue = createHash("md5");
  for await (const chunk of createReadStream(output)) hashValue.update(chunk);
  console.log(`已下载: ${output}`);
  console.log(`大小: ${item.size} bytes`);
  if (item.md5) console.log(`MD5: ${hashValue.digest("hex")}（接口值: ${item.md5}）`);
}

main().catch((error) => die(error.message));
