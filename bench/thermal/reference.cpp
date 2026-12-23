// Matched finite-box reference. One complex amplitude per joint Fock state
// for each of 8 independent inputs. Build via reference.py (GNU C++).
#include <cmath>
using Vec = double __attribute__((vector_size(64),aligned(8)));
struct C { Vec r, i; };
struct Z { double r, i; };
constexpr int q=LEVELS, N=IONS, D=q*q*q*q*(N==5?q:1);

template <int S> void mode(const Z* gate,C* __restrict__ v) {
    for (int group=0;group<D;group+=q*S) for (int offset=0;offset<S;offset++) {
        C *b=v+group+offset, out[q];
        #pragma GCC unroll 11
        for (int a=0;a<q;a++) {
            Vec r={},i={};
            #pragma GCC unroll 11
            for(int d=0;d<q;d++) {
                const auto z=gate[a*q+d];
                auto c=b[S*d];
                r+=z.r*c.r-z.i*c.i;
                i+=z.r*c.i+z.i*c.r;
            }
            out[a]={r,i};
        }
        for (int a=0;a<q;a++) b[a*S]=out[a];
    }
}
extern "C" void propagate(const Z* phases,const Z* gates,C* __restrict__ up,
                          C* __restrict__ down,Vec* output,int steps) {
    // Δ/Ω is either zero or one in this comparison. Neighboring half
    // rotations combine to a full spin step between recorded samples.
    constexpr int d=DETUNED;
    const double h=std::sqrt(1.+d*d), a=cos(h*M_PI/96), b=sin(h*M_PI/96)/h,
                 c=cos(h*M_PI/48), s=sin(h*M_PI/48)/h;
    for (int j=0;j<D;j++) {
        const auto u=up[j];
        down[j]={b*u.i,-b*u.r};
        up[j]={a*u.r+d*b*u.i,a*u.i-d*b*u.r};
    }
    for (int step=0;step<steps;step++) {
        const Z *g=gates;
        if constexpr(N==5) {mode<q*q*q*q>(g,down);g+=q*q;}
        mode<q*q*q>(g,down);
        mode<q*q>(g+q*q,down);
        mode<q>(g+2*q*q,down);
        mode<1>(g+3*q*q,down);
        Vec norm={};
        for (int j=0;j<D;j++) {
            const auto u=up[j],v=down[j]; const auto z=phases[j];
            const Vec r=u.r*z.r-u.i*z.i, i=u.r*z.i+u.i*z.r;
            const Vec ur=a*r+b*(v.i+d*i), ui=a*i-b*(v.r+d*r);
            norm+=ur*ur+ui*ui;
            up[j]={c*r+s*(v.i+d*i),c*i-s*(v.r+d*r)};
            down[j]={c*v.r+s*(i-d*v.i),c*v.i-s*(r-d*v.r)};
        }
        output[step]=2.0*norm-1.0;
    }
}
