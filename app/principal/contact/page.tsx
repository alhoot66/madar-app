'use client';
import {ContactForm} from '../../_components/ContactForm';
import {PrincipalShell} from '../../_components/PrincipalShell';
import {roleLabel} from '../../../lib/roles';

// «اتصل بنا» داخل صفحة الإدارة الواحدة، بقائمتها الجانبية.
export default function PrincipalContact() {
  return (
    <PrincipalShell title="اتصل بنا والاقتراحات">
      {({profile, girls}) => (
        <div style={{maxWidth: 620, margin: 'auto'}}>
          <ContactForm school={profile.schools?.name} account={roleLabel(profile.role, girls)}/>
        </div>
      )}
    </PrincipalShell>
  );
}
