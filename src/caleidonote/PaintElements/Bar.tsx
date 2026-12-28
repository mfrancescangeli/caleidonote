import Symbol from './Symbol';
import NotePaintContext from './NotePaintContext';
import { BarStyle } from '../pattern/types';

// A line across the staff: single, double, or final (thin and thick)
class Bar extends Symbol
{
    style: BarStyle;

    constructor(style: BarStyle, x: number, context: NotePaintContext)
    {
        super(x, context);
        this.style = style;
        const halfStaff = 2 * context.space;
        this.bb.extendToPoint(style === '|' ? 0 : -0.5 * context.space, -halfStaff);
        this.bb.extendToPoint(style === '|]' ? 0.3 * context.space : 0, halfStaff);
    }

    draw = (ctx: CanvasRenderingContext2D): void =>
    {
        const { left, top } = this.bb;
        const y = this.centerY + top();
        ctx.fillRect(this.centerX + left(), y, 1, this.bb.h);
        if (this.style !== '|')
        {
            ctx.fillRect(this.centerX, y, this.style === '|]' ? 0.3 * this.context.space : 1, this.bb.h);
        }
    }
}

export default Bar;
