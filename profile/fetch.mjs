import {readFileSync, mkdirSync, writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const {username}=JSON.parse(readFileSync('config.json'))
const token=process.env.GITHUB_TOKEN
if(!token){
  console.log('No GITHUB_TOKEN. Keeping cached data or using the labelled sample.')
  process.exit(0)
}
async function query(fields,variables={}){
  const response=await fetch('https://api.github.com/graphql',{
    method:'POST', headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify({query:fields,variables})
  })
  if(!response.ok) throw Error('GitHub HTTP '+response.status)
  const {data,errors}=await response.json()
  if(errors?.length) throw Error(errors.map(e=>e.message).join('; '))
  return data
}
const page='pageInfo{hasNextPage endCursor}'
const langs='edges{size node{name color}} '+page
const stats='followers{totalCount} contributionsCollection{totalCommitContributions totalPullRequestContributions totalIssueContributions contributionCalendar{totalContributions weeks{contributionDays{date contributionCount contributionLevel}}}}'
let cursor=null, result
const languages=new Map()
do{
  const {user}=await query(`query($login:String!,$cursor:String){
    user(login:$login){${cursor?'':stats}
      repositories(first:50,after:$cursor,privacy:PUBLIC,ownerAffiliations:[OWNER]){
        totalCount ${page} nodes{id isFork stargazerCount languages(first:100){${langs}}}
      }
    }
  }`,{login:username,cursor})
  const repos=user.repositories
  if(!result){
    const c=user.contributionsCollection
    result={username,followers:user.followers.totalCount,commits:c.totalCommitContributions,
      prs:c.totalPullRequestContributions,issues:c.totalIssueContributions,stars:0,repos:repos.totalCount,
      total:c.contributionCalendar.totalContributions,days:c.contributionCalendar.weeks.flatMap(w=>w.contributionDays)}
  }
  for(const repo of repos.nodes){
    result.stars+=repo.stargazerCount
    if(repo.isFork) continue
    let batch=repo.languages
    while(batch){
      for(const {size,node} of batch.edges){
        const item=languages.get(node.name)??{...node,size:0}
        item.size+=size
        languages.set(node.name,item)
      }
      if(!batch.pageInfo.hasNextPage) break
      batch=(await query(`query($id:ID!,$after:String!){node(id:$id){... on Repository{languages(first:100,after:$after){${langs}}}}}`,{id:repo.id,after:batch.pageInfo.endCursor})).node.languages
    }
  }
  cursor=repos.pageInfo.hasNextPage?repos.pageInfo.endCursor:null
}while(cursor)
result.languages=[...languages.values()].sort((a,b)=>b.size-a.size||a.name.localeCompare(b.name))
mkdirSync('data',{recursive:true})
writeFileSync('data/github.json',JSON.stringify(result,null,2)+'\n')
