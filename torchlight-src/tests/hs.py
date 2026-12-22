from PIL import Image
o=Image.new('RGB',(1900,1000),(70,70,70)); x=0
for n in ['h0a','h0b']:
    m=Image.open(n+'.png').convert('RGB'); m=m.resize((int(m.width*1000/m.height),1000)); o.paste(m,(x,0)); x+=m.width+8
y=0
for n in ['h1a','h1b']:
    m=Image.open(n+'.png').convert('RGB'); m=m.resize((int(m.width*490/m.height),490)); o.paste(m,(x,y)); y+=500
o.save('hs.jpg',quality=90)
