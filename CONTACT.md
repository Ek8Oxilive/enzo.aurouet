# Formulaire de contact

La page envoie du JSON à `POST /api/contact`, sur le même site. La [fonction Node.js Vercel](https://vercel.com/docs/functions/runtimes/node-js) se trouve dans `api/contact.mjs`. Aucun paquet supplémentaire n’est nécessaire. Une ouverture de la page en fichier local ou un hébergement purement statique ne suffit pas pour envoyer un courriel.

## Activation à prévoir

1. Vérifier si le projet Vercel possède déjà une intégration Resend et un expéditeur utilisable. Ne pas copier de clé dans le portfolio, dans un ticket ou dans le chat.
2. Disposer d’un compte Resend et d’un [domaine d’envoi vérifié](https://resend.com/docs/dashboard/domains/introduction). Vérifier que la boîte publique enzo.aurouet@enzoaurouet.fr reçoit bien les courriels. Elle reste la destination fixe. L’expéditeur peut utiliser un autre domaine vérifié.
3. Après autorisation, définir côté serveur dans Vercel `RESEND_API_KEY` avec une clé limitée à l’envoi et `CONTACT_FROM` avec une adresse seule du domaine vérifié, sans nom d’affichage. Éviter d’exposer les identifiants de production aux branches de prévisualisation. Sans configuration valide, la fonction répond 503 et conserve le texte dans le formulaire.
4. Après autorisation, déployer avec ces paramètres et vérifier la route sur Vercel. Un test réel distinct doit confirmer l’acceptation par Resend, la réception dans la boîte prévue et la bonne adresse de réponse. Le site annonce seulement l’acceptation pour envoi. Un rejet ultérieur ou un classement en courrier indésirable reste possible.

## Protection et fonctionnement

- Le serveur impose un corps JSON de 24 Kio maximum. Nom limité à 100 caractères, e-mail à 254, message à 4 000. Le nom et le message doivent contenir du texte. Le champ piège doit rester vide. Les champs supplémentaires, les requêtes provenant d’une autre origine déclarée et les en-têtes injectés dans l’adresse sont refusés.
- Seule l’adresse validée du visiteur alimente `reply_to`. Le destinataire et le sujet restent fixes, le message est en texte brut. L’application ne journalise ni le corps du message ni les réponses du fournisseur.
- Le serveur impose cinq tentatives en dix minutes par adresse IP et par instance active, erreurs de validation comprises après contrôle d’origine et de format. Il conserve au plus 2 048 entrées en mémoire. L’adresse vient des [en-têtes Vercel](https://vercel.com/docs/headers/request-headers). Si elle est absente ou invalide, les visiteurs concernés partagent le même compteur. Cette limite peut toucher des personnes qui partagent une connexion. Elle se réinitialise au redémarrage et ne couvre pas plusieurs instances. Pour un quota global, prévoir séparément un compteur partagé ou une règle de pare-feu Vercel.
- La fonction attend Resend pendant huit secondes au maximum. Le navigateur interrompt sa propre attente après douze secondes. Une interruption ne garantit pas l’absence d’envoi. Une nouvelle tentative sans édition ni rechargement réutilise la [clé d’idempotence Resend](https://resend.com/docs/dashboard/emails/idempotency-keys) pendant la fenêtre de 24 heures du fournisseur. Aucun renvoi automatique.
- Seule une réponse positive du fournisseur avec un identifiant déclenche l’effacement des champs. Une erreur laisse les données à l’écran, sans sauvegarde persistante. Le lien e-mail direct reste disponible.

## Vérification hors ligne

Avec Node.js 22 ou plus récent, lancer `node tests/contact.test.mjs`. Les tests injectent un transport simulé et des données fictives. Ils ne nécessitent aucune variable secrète et ne contactent pas Resend. Ils couvrent le routage, la validation, les limites, le délai, les erreurs, les tentatives répétées et l’acceptation simulée. Ils ne valident pas la configuration du projet Vercel ni la délivrabilité.
