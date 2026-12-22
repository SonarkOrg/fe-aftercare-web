import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { ControlContainer, NgForm } from '@angular/forms';
import { COMMUNICATION_NATURES, RECIPIENT_KINDS } from '../../../models/communication.model';
import { RegisterErrors, RegisterForm } from './register-form';

/** The art. 265 register fields (PRIV-A-25), shared by the register drawer and the third-party export. Lives inside the parent's <form>; edits `form` in place. */
@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
  selector: 'app-register-fields',
  templateUrl: './register-fields.component.html',
  // the fields join the parent's <form> (submit, validity) instead of opting out of it
  viewProviders: [{ provide: ControlContainer, useExisting: NgForm }]
})
export class RegisterFieldsComponent {
  @Input({ required: true }) form!: RegisterForm;
  @Input() errors: RegisterErrors = {};
  @Input() today = '';
  /** Element id prefix: `comm` keeps the register drawer's ids. */
  @Input() idPrefix = 'comm';

  readonly natures = COMMUNICATION_NATURES;
  readonly kinds = RECIPIENT_KINDS;
}
