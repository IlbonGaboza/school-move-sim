from math import cos, sin, tau


def build(vertices, faces, shades, *, limbs=None):
    def form(color, rows, sides=12, power=1):
        first = len(vertices)
        for z, x, y, w, d in rows:
            for i in range(sides):
                a = tau*(i+.5)/sides
                u, v = cos(a), sin(a)
                vertices.append((x + w*u*abs(u)**(power-1), y + d*v*abs(v)**(power-1), z))
                shades.append((*color, 1))
        faces.append(tuple(reversed(range(first, first+sides))))
        for r in range(len(rows)-1):
            base = first + r*sides
            for i in range(sides):
                a, b = base+i, base+(i+1)%sides
                faces.append((a,b,b+sides,a+sides))
        faces.append(tuple(range(len(vertices)-sides, len(vertices))))

    def oval(color,x,y,z,w,d,h,sides=10):
        form(color, [(z+h*sin(a),x,y,w*cos(a),d*cos(a))
                     for a in (-1.52,-.88,-.4,0,.4,.88,1.52)], sides)

    skin = (.76,.415,.265)
    hair = (.025,.016,.014)
    navy = (.026,.038,.065)
    shirt = (.76,.81,.87)
    trim = (.014,.019,.03)
    zipline = (.32,.35,.39)
    canvas = (.94,.94,.94)
    for s in (-1,1):
        x = .077*s
        start = len(vertices)
        form(navy, [(z,x,y,w,d) for z,y,w,d in [
            (.083,.003,.059,.066),(.119,.005,.062,.07),(.135,.004,.056,.063),
            (.21,.01,.054,.06),(.393,.003,.063,.068),(.43,-.006,.064,.074),
            (.447,-.003,.061,.069),(.49,0,.067,.076),(.7,.002,.082,.098),
            (.79,0,.078,.092)]],16)
        form((.63,.65,.67),[(0,x,-.038,.055,.13),(.012,x,-.038,.058,.134),
                              (.031,x,-.038,.058,.134)],16,.67)
        form(trim,[(.029,x,-.038,.057,.133),(.053,x,-.037,.056,.128),
                   (.065,x,-.026,.055,.117),(.099,x,.002,.051,.075),
                   (.118,x,.011,.047,.063)],16,.73)
        for j in range(3):
            oval(zipline,x,-.098+j*.013,.078+j*.006,.033,.003,.002,6)
        if limbs is not None:
            limbs['leg', s] = range(start, len(vertices))
        start = len(vertices)
        form(skin,[(.768,.206*s,-.036,.026,.03),(.856,.21*s,-.025,.031,.036),
                   (.963,.214*s,0,.042,.046),(1.024,.214*s,.012,.039,.044),
                   (1.135,.204*s,.001,.047,.054)],16)
        form(shirt,[(1.064,.215*s,.008,.063,.071),(1.079,.215*s,.01,.064,.073),
                    (1.085,.215*s,.009,.059,.067),(1.11,.213*s,0,.061,.071),
                    (1.18,.201*s,0,.062,.078),(1.239,.189*s,0,.066,.078),
                    (1.277,.166*s,0,.052,.063),(1.293,.145*s,0,.034,.04)],20)
        oval(skin,.206*s,-.04,.743,.027,.037,.055)
        for j in range(4):
            oval(skin,.206*s,-.065+.016*j,.699,.014,.009,.034-abs(j-1)*.004,6)
        oval(skin,.187*s,-.069,.739,.012,.014,.034,8)
        if limbs is not None:
            limbs['arm', s] = range(start, len(vertices))

    rows = [(.794,.145,.099),(.823,.144,.103),(.847,.16,.112),(.865,.162,.115),
            (.89,.15,.105),(.96,.148,.102),(1.08,.156,.108),(1.18,.177,.119),
            (1.248,.184,.099),(1.289,.139,.079),(1.305,.075,.066)]
    sides = 48 if limbs is not None else 20
    panels = []
    for (z,w,d),(zz,ww,dd) in zip(rows,rows[1:]):
        rings = 1+round((zz-z)*(85 if limbs is not None else 24))
        for j in range(rings):
            t = j/rings
            panels.append((z+(zz-z)*t,0,0,w+(ww-w)*t,d+(dd-d)*t))
    panels.append((1.305,0,0,.075,.066))
    start = len(vertices)
    form(shirt,panels,sides)
    for i in range(start,len(vertices)):
        x,y,h = vertices[i]
        a = tau*((i-start)%sides+.5)/sides
        waist = max(0,1-abs(h-.884)*5)
        fold = .003*sin(13*a+11*h)+waist*(.005*sin(76*h+4*sin(3*a))+.003*sin(18*a-22*h))
        vertices[i] = (x+fold*cos(a),y+fold*sin(a),h)
        shades[i] = (*[c*min(1.05,.94+fold*15) for c in shirt],1)
    form(navy,[(.743,0,0,.153,.104),(.82,0,0,.149,.105)],24)
    form(trim,[(.789,0,0,.155,.107),(.822,0,0,.153,.108)],24)
    oval(zipline,0,-.11,.804,.024,.004,.015)
    form(shirt,[(1.267,0,-.004,.086,.085),(1.328,0,0,.069,.068)],20)
    for side in (-1,1):
        form((.71,.77,.86),[(1.213,.046*side,-.12,.004,.003),
             (1.267,.044*side,-.099,.038,.013),(1.309,.028*side,-.068,.027,.016)],10)
    tie = []
    for j in range(25):
        z = .852+j*.017
        y = -next(d+(dd-d)*(z-h)/(hh-h) for (h,_,d),(hh,_,dd) in zip(rows,rows[1:]) if h<=z<=hh)-.012
        width = min(.032,.006+.026*j,.017+.001*(24-j))
        tie.append((z,0,y,width,.007))
        if j%2:
            start = len(vertices)
            form((.32,.41,.56),[(z,0,y,width+.0004,.008),(z+.005,0,y,width+.0004,.008)],12)
            for i in range(start,len(vertices)):
                x,v,h = vertices[i]
                vertices[i] = (x,v,h+.44*x)
    form(navy,tie,12)
    oval(navy,0,-.104,1.271,.022,.016,.026)
    oval(canvas,.086,-.105,1.17,.019,.005,.012)
    if limbs is not None:
        return
    form(skin,[(1.27,0,0,.057,.059),(1.417,0,-.01,.049,.052)],16)
    form(skin,[(z,0,y,w,d) for z,y,w,d in [
        (1.366,-.069,.022,.026),(1.38,-.045,.052,.055),(1.414,-.026,.071,.082),
        (1.454,-.017,.084,.098),(1.486,-.014,.085,.096),
        (1.536,-.008,.085,.097),(1.574,0,.071,.076),(1.59,0,.052,.058)]],24)
    for s in (-1,1):
        oval(skin,.083*s,-.006,1.447,.013,.019,.029)
        oval((.59,.257,.172),.092*s,-.011,1.449,.004,.011,.018)
        oval((.68,.57,.48),s*.033,-.104,1.468,.017,.005,.005)
        oval(hair,s*.032,-.108,1.468,.006,.003,.006)
        oval(hair,s*.033,-.103,1.484,.019,.003,.0028)
    form(skin,[(1.432,0,-.111,.011,.007),(1.442,0,-.114,.01,.014),
               (1.473,0,-.106,.005,.006)],10)
    oval((.34,.104,.075),0,-.108,1.411,.017,.003,.002)
    form(hair,[(1.394,0,.051,.06,.036),(1.42,0,.05,.079,.052),
               (1.47,0,.035,.094,.072),(1.507,0,-.006,.098,.113),
               (1.557,0,-.006,.095,.11),(1.598,-.006,0,.07,.081),
               (1.616,-.011,0,.032,.036),(1.618,-.01,0,.012,.013)],28)
    for i in range(32):
        a = tau*i/32
        color = tuple(c*(1+.27*sin(i*39)) for c in hair)
        z = 1.455-.06*sin(a)+.01*cos(i*17)+.012*cos(a)
        form(color,[(z,.096*cos(a),.106*sin(a)-.01,.003,.004),
                    (z+.023,.092*cos(a+.1),.107*sin(a+.1)-.009,.013,.014),
                    (1.553,.09*cos(a+.18),.099*sin(a+.18)-.007,.014,.016),
                    (1.592,.067*cos(a+.28)-.006,.076*sin(a+.28),.012,.012),
                    (1.614,.031*cos(a+.51)-.011,.034*sin(a+.51),.004,.004)],7)
