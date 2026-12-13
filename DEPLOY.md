# 星河入梦 · 签名收礼服务

解压到独立目录，使用 Node.js 22 或更新版本，从解压目录运行。包内自带验签公钥，无需安装依赖。将下面的示例域名换成实际收礼站点，协议、域名、端口要与制礼台填写的地址一致。

```sh
GIFT_PUBLIC_URL=https://gift.example.com/ node serve.mjs
```

Windows PowerShell

```powershell
$env:GIFT_PUBLIC_URL = "https://gift.example.com/"
node serve.mjs
```

服务默认监听 127.0.0.1:8083，可用 GIFT_PORT 和 GIFT_BIND 修改。通过 HTTPS 反向代理整个站点，保留原始 Host（包括非默认端口）、查询字符串、Cookie 和 Set-Cookie。关闭代理缓存和含查询参数的访问日志。首页和资源全部交给签名服务处理，勿将 dist、源码或归档目录作为公开静态目录。新版本部署后重启服务并重新打开完整礼物链接。

裸首页预期返回 403。在本机制礼台选择正式站点并签发链接，使用隐私窗口验证开盒、写信与手势。私钥留在制礼电脑，迁移时保留相同密钥对和站点地址以延续旧签名。链接可转发给持有者，签名校验不提供内容加密。公网摄像头需要 HTTPS 和使用者授权，未授权仍可点击召唤。
