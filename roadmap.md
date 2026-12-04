# Amélioration d’Analyser mon projet
- [x] Vérifier la sélection multiple et la limite de 20 documents.
- [x] Renforcer les prompts du parcours projet sans changer les autres parcours.
- [x] Contrôler les références après analyse sans réécrire le rapport.
- [x] Tester plusieurs dossiers et vérifier les fichiers modifiés.

# Correction technique n°3
- [x] Renforcer les contrôles déterministes des sections, références et valeurs contextualisées.
- [x] Afficher les anomalies et limites en français/arabe, avec compatibilité des anciens rapports.
- [x] Tester les 22 scénarios demandés et la reprise simulée ; vérifier l’isolation des prompts et autres parcours.
- [x] Éviter les faux écarts de dimensions reformulées et tester les valeurs décimales équivalentes.

# Sélection des fichiers sur mobile et PC
- [x] Retirer le filtre natif et conserver la validation locale des formats et la limite de 20 fichiers.
- [x] Sécuriser les ajouts, l’annulation et la reprise d’une analyse enregistrée.
- [x] Vérifier les régressions (6 tests) et l’ajout de Word, PDF et JPEG sur navigateur aux formats Android/iPhone/PC sans appel IA ; sélecteurs natifs sur appareils physiques non vérifiés.
- [x] Restaurer les fichiers choisis après un rechargement mobile, sans modifier la page de test cachée ni lancer d’analyse.

# Paramètre Claude refusé
- [x] Omettre uniquement `temperature` pour `claude-sonnet-5-5` dans le connecteur partagé.
- [x] Vérifier la requête avec un appel simulé local, sans IA (1 test réussi).
- [x] Redéployer uniquement `btp-analysis-job`, sans relancer d’analyse (succès confirmé).