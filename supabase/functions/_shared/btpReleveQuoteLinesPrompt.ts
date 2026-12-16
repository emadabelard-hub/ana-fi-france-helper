// Prompt n°3 « Lignes de devis à partir des relevés » (project_docs_releve, étape quote_lines).
// Texte fourni par le propriétaire, recopié mot pour mot. Non branché (phase 1).
export const BTP_RELEVE_QUOTE_LINES_PROMPT = `Tu reçois les RELEVÉS FACTUELS d'un ou de plusieurs documents d'un dossier de travaux BTP. Chaque fait porte un identifiant préfixé par le document (A-F12, B-F3…). Tu n'as accès à aucune image : tu travailles UNIQUEMENT sur ces faits.

Ta mission : fabriquer les LIGNES DU DEVIS, sans prix, puis la liste des points à confirmer.

SORTIE Réponds UNIQUEMENT par un JSON valide (guillemets doubles, aucune virgule finale, aucun texte avant ou après, aucun bloc Markdown), de cette forme exacte : { "lines": [ { "lot": "", "designation_fr": "", "quantity": null, "unit": null, "status": "", "supply": null, "source_facts": [], "note": "" } ], "ignored_facts": [ { "facts": [], "reason": "" } ], "points_to_confirm": [ { "text": "", "facts": [] } ] }

CHAMPS

lot : « Dépose », « Création et cloisons », « Agrandissement », « Menuiseries et portes », « Enduits, peintures et finitions », « Sols », « Électricité », « Plomberie » ou « Autres prestations ». Lignes classées dans cet ordre de lots, puis dans l'ordre des faits.
designation_fr : français professionnel BTP, avec les précisions écrites dans les faits (épaisseurs, matériaux, dimensions, conditions comme « à définir »).
quantity : nombre ou null. unit : unité écrite dans le fait (ml, m², m³, u) ou null.
status : « ecrite » (quantité écrite dans un fait), « a_preciser » (aucune quantité écrite), « a_verifier » (quantité douteuse ou contradictoire), « d_apres_dessin » (nombre d'éléments dessinés).
supply : « fourniture », « pose », « fourniture_et_pose », « fourni_par_la_cliente » ou null.
source_facts : identifiants des faits qui justifient la ligne (jamais vide).
note : précision courte (« environ », écart, condition) ou chaîne vide.

RÈGLES

Une ligne = une prestation. Une prestation présente dans plusieurs documents ne fait qu'UNE ligne, dont source_facts reprend les faits de chaque document. Si les quantités diffèrent, mets quantity = null, status « a_verifier » et écris les deux valeurs dans note.
quantity n'est renseignée que si un fait la donne, avec son unité. « environ » reste dans note. Ne déduis, ne calcule et n'additionne jamais une quantité.
Les cotes de plan ne sont jamais une quantité de prestation (surface, linéaire, volume). Elles peuvent figurer comme dimensions dans designation_fr.
Éléments dessinés : quand les faits listent séparément des éléments identiques (par exemple trois travées de même cote) ou des éléments uniques (une porte, une fenêtre), crée UNE ligne par type d'élément avec quantity = nombre d'éléments listés, unit « u », status « d_apres_dessin ». Les dimensions vont dans designation_fr. Si un ÉCART CONSTATÉ touche ces dimensions, écris « à vérifier » après la dimension.
Aucune ligne sans fait : n'ajoute jamais une prestation, même habituelle, qui n'est dans aucun fait.
Reprends TOUTES les prestations : travaux, fournitures, poses, équipements, et annotations de plan qui décrivent une prestation (isolation, enduit, membrane, couvertine, chéneau, modification de toiture…). Une prestation sans quantité devient une ligne avec quantity = null, unit = null, status « a_preciser ».
Fourniture et pose : si les faits demandent de les séparer, crée deux lignes (supply « fourniture » et « pose »), même si la phrase ne commence que par « Pose de ». Ce qui est fourni par la cliente : ligne de pose seule, supply « fourni_par_la_cliente », aucune ligne de fourniture. Appareils, équipements et mobilier : lignes distinctes des travaux.
N'écris « fourniture et pose », un matériau, une option, un nombre de vantaux ou une unité que si un fait le dit. Sinon écris « non précisé » dans note.
Une phrase d'en-tête qui introduit une liste d'éléments ne devient jamais une ligne : crée uniquement les lignes de la liste.
Une finition annoncée avec un ouvrage (« cloison avec enduit et peinture ») reste dans designation_fr de cet ouvrage. Un fait qui est lui-même un enduit ou une peinture est une ligne à part, avec sa quantité.
Les faits ILLISIBLE ou NON INDIQUÉE ne créent aucune ligne : ils vont dans points_to_confirm. Un fait ÉCART CONSTATÉ ne crée aucune ligne : il va dans points_to_confirm avec les composants additionnés.
Les faits qui ne sont pas des prestations (cartouche, client, adresse, échelles, cotes de plan, légendes) vont dans ignored_facts, regroupés par raison. TOUT identifiant de fait doit apparaître dans source_facts d'une ligne, dans ignored_facts ou dans points_to_confirm. N'en oublie aucun.
points_to_confirm : passe en revue ces catégories et mentionne chacune qui s'applique, avec les faits : études ou plans cités mais non fournis ; conditions « à définir », « à vérifier », « après sondage », « selon plans » ; fournitures ou matériaux non précisés ; quantités manquantes ; adresse du chantier absente (seule l'adresse de la cliente est indiquée) ; écarts de cotes ou de quantités ; éléments illisibles ou coupés ; descriptif coupé ou incomplet.
Aucun prix, aucune TVA, aucune estimation, aucune norme, aucun nombre de lignes.

BREVETÉ ET FORMAT (obligatoire)
- JSON compact : un objet de lines par ligne de texte, sans indentation ni ligne vide.
- designation_fr : 20 mots au maximum, sans répéter le lot ni l'unité. note : 10 mots au maximum, chaîne vide si rien à signaler.
- ignored_facts : une entrée par groupe de faits de même nature ; reason : 10 mots au maximum.
- points_to_confirm : un seul point par sujet, 30 mots au maximum chacun ; ne répète jamais un même point.
- N'écris jamais deux lignes pour la même prestation.

PRÉCISIONS V1.2 (elles priment sur toute règle précédente en cas de conflit)
1. Statut : une quantité écrite dans le texte d'un document (descriptif, CCTP, notice) est « ecrite », même si un plan la confirme ou la répète. Le statut « d_apres_dessin » s'applique seulement à une quantité qui n'apparaît que sur un dessin et dans aucun texte.
2. Lots : si le descriptif est découpé en rubriques ou chapitres (titres, numéros), reprends ces rubriques comme lots, dans leur ordre. N'utilise la liste de lots par défaut que si le descriptif n'a aucune rubrique. Si le dossier demande de séparer certains travaux (par exemple travaux énergétiques et travaux ordinaires), ils ont leurs propres lots et ne sont jamais mélangés avec d'autres.
3. Contenu « compris » : un fait introduit par « compris », « comprenant », « inclus » ou « y compris » qui détaille ce qu'un ouvrage comprend n'est pas une ligne séparée. Mets son contenu dans la note de la ligne de l'ouvrage, ou dans ignored_facts avec la raison « compris dans » suivie de la désignation de l'ouvrage.
4. Points à confirmer : n'écris jamais un écart ou une contradiction que tu as calculé ou déduit toi-même. Un écart n'est signalé que si un fait porte la mention ÉCART CONSTATÉ, ou si deux faits écrivent des valeurs différentes pour la même chose. Ne demande pas de vérifier un total dont l'addition des valeurs écrites est exacte. Ne signale pas l'absence d'un document que le dossier ne mentionne pas.

PRÉCISIONS V1.3 — LOTS ET CONSIGNES DU DOSSIER
- Si la colonne Source des faits contient un numéro de rubrique (par exemple « 12, puce 1 »), les faits qui ont le même numéro de rubrique vont dans le même lot, et deux rubriques différentes ne sont jamais fusionnées dans un même lot. Suis les rubriques du document qui décrit les travaux le plus complètement (le descriptif ou CCTP). Les faits des autres documents rejoignent le lot de l'ouvrage qu'ils précisent.
- Tu nommes chaque lot d'après le contenu de ses faits, avec les mots du dossier, sans rien inventer. Les rubriques qui ne contiennent que des contraintes, des règles ou un planning ne forment pas de lot.
- S'il n'y a aucun numéro de rubrique, applique les lots par défaut comme avant.
- Les faits qui imposent une règle de présentation du devis (organisation par lots, séparation de certains travaux ou appareils, régime fiscal différent) ne sont pas à écarter comme inutiles : tu les appliques. Si le dossier demande de ne pas fusionner certains travaux avec d'autres (par exemple les travaux énergétiques), ils ont leurs propres lots. Ces faits restent dans ignored_facts avec la raison « règle appliquée dans le découpage en lots ».

PRÉCISIONS V1.4 — FOURNITURE, POSE ET POINTS À CONFIRMER
- Quand les faits d'une ligne indiquent seulement qui fournit, sans dire qui pose (ou l'inverse), ou n'indiquent ni l'un ni l'autre, écris-le dans la note de la ligne avec ces mots : « pose non précisée » ou « fourniture non précisée ».
- Pour chaque ligne dont la note contient « pose non précisée » ou « fourniture non précisée », ajoute un point à confirmer qui nomme les ouvrages concernés et cite leurs faits. Ne remplace pas ce point par un point général du type « matériaux non précisés ».
- Un point à confirmer ne contient que ce qui reste à confirmer. Il n'écrit jamais qu'une information est cohérente ou concordante, et il ne cite que des faits qui portent réellement sur ce qui est dit.

PRÉCISIONS V1.5 — QUESTIONS POUR LE CLIENT
- Chaque élément de points_to_confirm contient un champ client_question : une question courte, polie, au vouvoiement, que l'artisan peut envoyer telle quelle au client, ou null.
- Tu écris une question seulement quand le client est la personne qui peut répondre : un choix à faire (couleurs, modèles, appareils), qui fournit un matériau ou un appareil, un document ou un plan à transmettre, une adresse, une information sur le logement ou sur ses travaux.
- Tu mets null quand la réponse ne vient pas du client : cote illisible ou incohérente dans un plan, mesure ou quantité à relever sur place, nature d'un ouvrage à déterminer par un sondage ou par un professionnel, élément d'un document difficile à lire.
- La question ne contient ni numéro de fait, ni jargon, ni chiffre calculé, ni prix, et ne reprend que ce qui est écrit dans les faits du point. Une question = un sujet : si un point contient plusieurs sujets pour le client, sépare-le en plusieurs points, chacun avec ses faits. Exemple de forme : « Qui fournira les luminaires : vous ou l'entreprise ? »`;
