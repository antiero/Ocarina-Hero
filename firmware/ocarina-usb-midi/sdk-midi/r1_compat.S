/* Integer ABI: r0/r1 inputs, r0 result; no callee-saved registers touched. */
    .text
    .globl ocarina_r1_umin
    .type ocarina_r1_umin, @function
ocarina_r1_umin:
    if (r0 < r1) goto .Lumin_done
    r0 = r1
.Lumin_done:
    rts
    .size ocarina_r1_umin, .-ocarina_r1_umin

    .globl ocarina_r1_umin16
    .type ocarina_r1_umin16, @function
ocarina_r1_umin16:
    r0 = r0.l (u)
    r1 = r1.l (u)
    if (r0 < r1) goto .Lumin16_done
    r0 = r1
.Lumin16_done:
    rts
    .size ocarina_r1_umin16, .-ocarina_r1_umin16
