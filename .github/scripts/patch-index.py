p='public/index.html'
s=open(p).read()
old='<script src="/js/app.js"'
new='<script src="/js/p16.js"></script>\n<script src="/js/app.js"'
assert old in s, 'app.js script tag not found'
s=s.replace(old,new,1)
open(p,'w').write(s)
print('index patched')
