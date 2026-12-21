import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
const port=Number(process.env.PORT||4371)
createServer(async(req,res)=>{
  const path=req.url.split('?')[0]
  const page=path==='/'||path==='/preview.html'
  if(!page&&!/^\/cards\/[a-z0-9-]+\.svg$/.test(path)) return res.writeHead(404).end()
  try{
    const data=await readFile(new URL(page?'preview.html':'.'+path,import.meta.url))
    res.writeHead(200,{'Content-Type':page?'text/html; charset=utf-8':'image/svg+xml'}).end(data)
  }catch{res.writeHead(404).end()}
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port))
