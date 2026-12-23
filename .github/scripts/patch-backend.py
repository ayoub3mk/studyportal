import re

# Patch db.js
p='db.js'
s=open(p).read()
funcs='''\n/* ============================================================
   الأمان المتقدم (Stage 16)
   ============================================================ */
var accountSecurityReady = None_placeholder
'''.replace('None_placeholder','None')
# placeholder not used; rewrite below
