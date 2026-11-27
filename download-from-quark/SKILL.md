---
name: download-from-quark
description: 解析夸克网盘公开分享链接，列出目录并下载指定文件到本地。用户提到夸克网盘、pan.quark.cn 分享 URL、下载分享文件或要求解析直链时使用。
---

# 夸克网盘下载

## 快速使用

在本 skill 目录执行：

```bash
node scripts/dl-quark.mjs '<分享 URL>' --name 'okraTv.apk' --out './okraTv.apk'
```

先查看当前目录文件：

```bash
node scripts/dl-quark.mjs '<分享 URL>' --list
```

## 工作规则

1. 从 URL 路径读取分享 ID，从 `#/list/share/<目录 fid>` 读取当前目录；没有目录 fid 时使用根目录。
2. 调用夸克公开分享接口获取 `stoken` 和文件列表。
3. 使用 `--name` 精确匹配文件名，大小写不敏感；匹配不唯一时停止并要求先 `--list`。
4. 调用下载接口生成临时地址，并带上接口返回的临时 Cookie 下载。
5. 先写入 `.part` 文件，成功后再改名，避免留下看似完整的半截文件。
6. 校验下载大小；接口 MD5 与实际文件不一致时只报告差异，不把可读文件误判为失败。

## 限制

只处理无需提取码的公开分享。需要登录、提取码、验证码或会员权限时停止，不尝试绕过。
