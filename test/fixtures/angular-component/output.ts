@Component({
  selector: "app-button",
  template: `
    <div class="flex p-4" [class]="on ? 'flex p-4' : ''">
      @if (on) {
        <b [ngClass]="{ 'flex p-4': on }"></b>
      }
    </div>
  `,
  styles: [
    `
      .a {
        @apply flex p-4;
      }
    `,
  ],
})
export class ButtonComponent {}
