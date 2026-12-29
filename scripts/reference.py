"""Independent NumPy transcription of ModelDB 141699 (BGnetwork.m), with exact exponentials
instead of tables. Writes tests/fixtures/reference.json, which the TypeScript port must match."""
import json, sys
import numpy as np
E = np.exp
sg = lambda V, h, k: 1 / (1 + E(-(V - h) / k))
n, dt, T = 10, 0.01, 150.0

def run(pd, dbs_hz, seed):
    g = np.random.default_rng(seed)
    v1, v2, v3, v4 = (-62 + 5 * g.standard_normal(n) for _ in range(4))
    r = 2 * g.standard_normal(n)
    start = dict(th=v1.tolist(), stn=v2.tolist(), gpe=v3.tolist(), gpi=v4.tolist(), jitter=r.tolist())
    gp = lambda V: (sg(V, -50, 14), sg(V, -58, -12), sg(V, -70, -2))
    N2, H2, R2, C2 = sg(v2, -32, 8), sg(v2, -39, -3.1), sg(v2, -67, -2), sg(v2, -20, 8)
    H1, R1 = sg(v1, -41, -4), sg(v1, -84, -4)
    N3, H3, R3 = gp(v3); N4, H4, R4 = gp(v4)
    CA2 = CA3 = CA4 = 0.1
    S2 = S3 = S4 = Z2 = Z4 = np.zeros(n)
    trace, counts = [], np.zeros(3, int)
    for i in range(int(T / dt)):
        t = i * dt
        Ist = 3.5 if (t % 70) >= 20 and (t % 70) < 25 else 0.0
        Idbs = 300.0 if dbs_hz and i % round(1000 / dbs_hz / dt) < 30 else 0.0
        V1, V2, V3, V4 = v1, v2, v3, v4
        S21, S31, S32 = np.roll(S2, 1), np.roll(S3, -1), np.roll(S3, 2)
        I1 = 0.05*(V1+70) + 3*sg(V1,-37,7)**3*H1*(V1-50) + 5*(0.75*(1-H1))**4*(V1+75) + 5*sg(V1,-60,6.2)**2*R1*V1 + 1.4*0.08*(V1+85)*S4
        b2 = 1/(1+E(-(R2-0.4)/0.1)) - 1/(1+E(4.0))
        It2 = 0.5*sg(V2,-63,7.8)**3*b2**2*(V2-140); Ica2 = 2*C2**2*(V2-140)
        I2 = 2.25*(V2+60) + 45*N2**4*(V2+80) + 37*sg(V2,-30,15)**3*H2*(V2-55) + It2 + Ica2 + 20*(V2+80)*CA2/(CA2+15) + 0.5*(V2+85)*(S3+S31)
        def pal(V, N, H, R, CA):
            It = 0.5*sg(V,-57,2)**3*R*(V-120); Ica = 0.15*sg(V,-35,2)**2*(V-120)
            I = 0.1*(V+65) + 30*N**4*(V+80) + 120*sg(V,-37,10)**3*H*(V-55) + It + Ica + 10*(V+80)*CA/(CA+10) + 0.5*0.3*V*(S2+S21) + 0.5*(V+85)*(S31+S32)
            return I, It, Ica
        I3, It3, Ica3 = pal(V3, N3, H3, R3, CA3); I4, It4, Ica4 = pal(V4, N4, H4, R4, CA4)
        v1 = V1 + dt*(-I1 + Ist)
        H1 = H1 + dt*(sg(V1,-41,-4)-H1)*(0.128*E(-(V1+46)/18) + 4/(1+E(-(V1+23)/5)))
        R1 = R1 + dt*(sg(V1,-84,-4)-R1)/(0.15*(28+E(-(V1+25)/10.5)))
        v2 = V2 + dt*(-I2 + 33 - 10*pd + Idbs)
        N2 = N2 + dt*0.75*(sg(V2,-32,8)-N2)/(1+100/(1+E((V2+80)/26)))
        H2 = H2 + dt*0.75*(sg(V2,-39,-3.1)-H2)/(1+500/(1+E((V2+57)/3)))
        R2 = R2 + dt*0.2*(sg(V2,-67,-2)-R2)/(7.1+17.5/(1+E((V2-68)/2.2)))
        CA2 = CA2 + dt*3.75e-5*(-Ica2-It2-22.5*CA2)
        C2 = C2 + dt*0.08*(sg(V2,-20,8)-C2)/(1+10/(1+E((V2+80)/26)))
        k2 = (V2 < -10) & (v2 > -10)
        S2 = S2 + dt*Z2; Z2 = Z2 + dt*(k2*0.43/(5*E(-1))/dt - 2/5*Z2 - S2/25)
        v3 = V3 + dt*(-I3 + 21 - 13*pd + r); v4 = V4 + dt*(-I4 + 22 - 6*pd)
        def gates(V, N, H, R, CA, It, Ica):
            tau = 0.05 + 0.27/(1+E((V+40)/12)); a, b, c = gp(V)
            return N+dt*0.1*(a-N)/tau, H+dt*0.05*(b-H)/tau, R+dt*(c-R)/30, CA+dt*1e-4*(-Ica-It-15*CA)
        N3, H3, R3, CA3 = gates(V3, N3, H3, R3, CA3, It3, Ica3)
        N4, H4, R4, CA4 = gates(V4, N4, H4, R4, CA4, It4, Ica4)
        S3 = S3 + dt*(2*(1-S3)*sg(V3-20,-57,2) - 0.04*S3)
        k4 = (V4 < -10) & (v4 > -10)
        S4 = S4 + dt*Z4; Z4 = Z4 + dt*(k4*0.3/(5*E(-1))/dt - 2/5*Z4 - S4/25)
        counts += [k2.sum(), ((V3 < -10) & (v3 > -10)).sum(), k4.sum()]
        if i % 500 == 499: trace.append([float(v[0]) for v in (v1, v2, v3, v4)])
    return dict(pd=pd, dbs=dbs_hz, start=start, trace=trace, counts=counts.tolist())

json.dump([run(0, 0, 1), run(1, 0, 2), run(1, 130, 3)], open('tests/fixtures/reference.json', 'w'))
