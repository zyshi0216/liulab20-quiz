# 刘组二十周年现场抢答

用现有 PPT 出题。来宾手机上选 A–D 或提交文字，管理员按题开放、查看各选项首位提交者并收题。首位以数据库接收有效提交的顺序为准。一个浏览器设备每轮只接受一次提交。

## 1. 初始化 Supabase

在 Supabase 新建项目，打开 SQL Editor，把 `setup.sql` 全文粘贴并运行一次。随后在 SQL Editor 新建查询，运行以下语句。将占位文字替换为活动指定的管理员密码。修改密码时也运行这条语句，旧登录会失效。

```sql
update public.quiz_room
set password_hash = extensions.crypt('替换成活动管理员密码', extensions.gen_salt('bf')),
    admin_token = gen_random_uuid()
where id = 1;
```

在 `config.js` 填写该项目的 Project URL 和 Publishable key（或旧版 anon key）。使用可公开的客户端密钥。管理员密码只在 SQL Editor 设置。

## 2. 部署 GitHub Pages

新建 GitHub 仓库，把 `index.html`、`app.js`、修改后的 `config.js` 放在仓库根目录。进入仓库 **Settings → Pages**，选择 **Deploy from a branch → main → /(root)**，保存。部署成功后访问 Pages 显示的网址。

## 3. 二维码与现场操作

1. 网站首页选「管理员登录」。登录后打开页面底部的访客链接，用 Chrome 右键「为此页面创建二维码」，下载 PNG 放在 PPT 开场页。
2. 来宾扫码、填姓名或桌号，只需加入一次。主持人点「开放本题」开始收答，点「收题」后在 PPT 揭晓。
3. 在后台查看正确选项对应的首位提交者。文字答复按提交顺序排列，主持人可照手卡判答。
4. 点「下一题」进入下一题，手机自动同步。点「刷新并清空记录」并确认，会删除全部历史提交，保留当前题号并关闭收答，可重新开放当前题。

正式使用前，先用两部手机测试同一个选项的首位、不同选项的首位，以及清空后重新作答。活动按约 50 人设计，正式使用前可用现场网络做一次集中提交彩排。
