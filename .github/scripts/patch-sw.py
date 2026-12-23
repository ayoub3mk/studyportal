p='public/service-worker.js'
s=open(p).read()
s=s.replace("var CACHE_NAME = 'study-portal-v68';","var CACHE_NAME = 'study-portal-v69';",1)
s=s.replace("    '/js/p15.js'\n", "    '/js/p15.js',\n    '/js/p16.js'\n",1)
open(p,'w').write(s)
print('sw patched')
