import sys
from PIL import Image
n=int(sys.argv[1]); cols=int(sys.argv[2]); im=[Image.open(f'l{i}.jpg') for i in range(n)]; w,h=im[0].size; r=(n+cols-1)//cols
o=Image.new('RGB',(w*cols,h*r))
for i,m in enumerate(im): o.paste(m,((i%cols)*w,(i//cols)*h))
o.save('sheet.jpg',quality=92)
