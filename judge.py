"""Adapters for local, trusted Python practice."""
import sys, json, math, traceback, io, contextlib, time
from collections import deque
from copy import deepcopy
from pathlib import Path

class ListNode:
    def __init__(self,val=0,next=None):
        self.val,self.next=val,next

class TreeNode:
    def __init__(self,val=0,left=None,right=None):
        self.val,self.left,self.right=val,left,right

class RandomNode:
    def __init__(self,x=0,next=None,random=None):
        self.val,self.next,self.random=x,next,random

class GraphNode:
    def __init__(self,val=0,neighbors=None):
        self.val,self.neighbors=val,neighbors if neighbors is not None else []

def linked(a,cycle=-1):
    nodes=[ListNode(v) for v in a]
    for x,y in zip(nodes,nodes[1:]): x.next=y
    if cycle>=0:nodes[-1].next=nodes[cycle]
    return nodes[0] if nodes else None

def chain(x):
    nodes=[]
    seen=set()
    while x is not None:
        if x in seen:raise ValueError('Unexpected cycle in returned list')
        seen.add(x)
        nodes.append(x)
        x=x.next
    return nodes

def tree(a):
    if not a:return None
    root=TreeNode(a[0])
    q=deque([root])
    it=iter(a[1:])
    while q:
        x=q.popleft()
        for field in ('left','right'):
            v=next(it,None)
            if v is not None:
                child=TreeNode(v)
                setattr(x,field,child)
                q.append(child)
    return root

def flatten(root):
    q=deque([root])
    seen=set()
    result=[]
    while q:
        x=q.popleft()
        if x is None:result.append(None)
        else:
            if x in seen:raise ValueError('A tree cannot reuse nodes')
            seen.add(x)
            result.append(x.val)
            q.extend([x.left,x.right])
    while result and result[-1] is None:result.pop()
    return result

def invoke(p,env,args):
    i=p['id']
    C=env[p['cls']]
    if p['names']==['calls']:
        first,*calls=args[0]
        obj=C(*first[1:])
        return [None]+[deepcopy(getattr(obj,call[0])(*call[1:])) for call in calls]
    raw=args[0]
    if i in (34,35,37,38,40,44):
        args[0]=linked(raw)
        if i in (35,40):args[1]=linked(args[1])
        if i==37:original={x:x.val for x in chain(args[0])}
    if i==36:args=[linked(*args)]
    if i==43:args=[[linked(a) for a in raw]]
    if i==39:
        nodes=[RandomNode(v) for v,k in raw]
        for j,(_,k) in enumerate(raw):
            nodes[j].next=nodes[j+1] if j+1<len(nodes) else None
            nodes[j].random=None if k is None else nodes[k]
        args=[nodes[0] if nodes else None]
    if i==82:
        nodes=[GraphNode(j+1) for j in range(len(raw))]
        for x,row in zip(nodes,raw):x.neighbors=[nodes[k-1] for k in row]
        args=[nodes[0] if nodes else None]
    if 45<=i<=59 and i!=57:
        args[0]=tree(raw)
        if i in (49,50):args[1]=tree(args[1])
        if i==51:
            byval={}
            def walk(x):
                if x:
                    byval[x.val]=x
                    walk(x.left)
                    walk(x.right)
            walk(args[0])
            args[1:]=[byval[k] for k in args[1:]]
    result=getattr(C(),p['method'])(*args)
    if i in (6,59):
        if not isinstance(result,str):raise TypeError('Encoder must return str')
        result=getattr(C(),'decode' if i==6 else 'deserialize')(result)
    if i in (37,83,86,136,138):
        if result is not None:raise ValueError('Modify in place and return None')
        result=args[0]
    if i in (34,35,37,38,40,43,44):
        out=chain(result)
        if i==37 and original!={x:x.val for x in out}:raise ValueError('Rewire the original nodes without changing values')
        return [x.val for x in out]
    if i==39:
        out=chain(result)
        if set(nodes)&set(out):raise ValueError('Copy shares nodes with input')
        idx={x:j for j,x in enumerate(out)}
        return [[x.val,None if x.random is None else idx[x.random]] for x in out]
    if i==82:
        if result is None:return []
        if result.val!=1:raise ValueError('Return the copy of node 1')
        todo=[result]
        seen={}
        while todo:
            x=todo.pop()
            if x in nodes:raise ValueError('Copy shares nodes with input')
            if x.val in seen:
                if seen[x.val] is not x:raise ValueError('Duplicate clone')
                continue
            seen[x.val]=x
            todo.extend(x.neighbors)
        return [sorted(y.val for y in seen[j].neighbors) for j in range(1,len(seen)+1)]
    if i in (45,57,59):return flatten(result)
    if i==51:
        if result not in byval.values():raise ValueError('Return an existing node')
        return result.val
    return result

def equal(a,b):
    if type(b) in (int,float):
        return type(a) in (int,float) and math.isclose(a,b,rel_tol=1e-7,abs_tol=1e-8)
    if type(a)!=type(b):return False
    if isinstance(b,list):return len(a)==len(b) and all(equal(x,y) for x,y in zip(a,b))
    return a==b

def check(i,args,a,b):
    if i in (4,12,67,68,69,71):
        return equal(sorted(sorted(x) for x in a),sorted(sorted(x) for x in b))
    if i in (3,5,62,70,72,74,75,76,79,85):return equal(sorted(a),sorted(b))
    if i==103:return isinstance(a,str) and len(a)==len(b) and a==a[::-1] and a in args[0]
    if i==88 and b:
        return equal(sorted(a),list(range(args[0]))) and all(a.index(x)>a.index(y) for x,y in args[1])
    if i==97 and b:
        if not isinstance(a,str) or sorted(a)!=sorted(b):return False
        words=args[0]
        return words==sorted(words,key=lambda w:[a.index(c) for c in w])
    return equal(a,b)

class Log(io.StringIO):
    def write(self,s):
        super().write(s[:max(0,4000-self.tell())])
        return len(s)

def run(req,bank):
    p=next(q for q in bank if q['id']==req['id'])
    i=p['id']
    tests=p['tests'] if req['mode']=='submit' else req['cases']
    env={'TreeNode':TreeNode,'ListNode':ListNode,'Node':GraphNode if i==82 else RandomNode,'__name__':'practice'}
    exec('from typing import *\nfrom collections import *\nfrom heapq import *\nfrom functools import *\nfrom itertools import *\nfrom bisect import *\nimport math, collections, heapq, functools, itertools, bisect',env)
    rows=[]
    import linecache
    source=req['code']
    linecache.cache['editor.py']=(len(source),None,source.splitlines(True),'editor.py')
    with contextlib.redirect_stdout(Log()) as log,contextlib.redirect_stderr(log):
        exec(compile(source,'editor.py','exec'),env)
    for case in tests:
        args=case[0]
        row={'case':case}
        with contextlib.redirect_stdout(Log()) as log,contextlib.redirect_stderr(log):
            try:
                start=time.perf_counter()
                value=invoke(p,env,deepcopy(args))
                row['ms']=round((time.perf_counter()-start)*1000,2)
                a=json.loads(json.dumps(value,default=lambda o:list(o),allow_nan=False))
                row['actual']=a
                row['ok']=None if len(case)==1 else check(i,args,a,case[1])
            except BaseException:
                row.update(ok=False,error=traceback.format_exc(limit=-5))
        row['log']=log.getvalue()
        rows.append(row)
        if req['mode']=='submit' and row['ok']==False:break
    return dict(rows=rows,total=len(tests))

if __name__=='__main__':
    sys.setrecursionlimit(5000)
    try:
        data=json.dumps(run(json.load(sys.stdin),json.loads(Path(__file__).with_name('bank.json').read_text(encoding='utf8'))))
        if len(data)>500000:raise ValueError('Output too large')
    except BaseException:
        data=json.dumps(dict(error=traceback.format_exc(limit=-5)))
    print(data)
