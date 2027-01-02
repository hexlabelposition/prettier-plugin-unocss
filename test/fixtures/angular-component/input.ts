@Component({
  selector: 'app-button',
  template: `
    <div class="p-4 flex" [class]="on ? 'p-4 flex' : ''">
      @if (on) { <b [ngClass]="{ 'p-4 flex': on }"></b> }
    </div>
  `,
  styles: [`
    .a { @apply p-4 flex; }
  `],
})
export class ButtonComponent {}
