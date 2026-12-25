Step: IS THE CHECK FAIR? Another session wrote the test files listed below from the issue, and the code fails them. Before the code is blamed, decide whether each file is fair. Change no file.

A file is fair only if a correct implementation of the issue must pass it. It is unfair when it demands a wording, a structure, a value or a choice that the issue does not give, when it contradicts the issue, or when it fails for its own mistake (wrong import, wrong set-up, wrong expected value). The code being wrong does not make it unfair.

Give one `blocking` finding for each UNFAIR file, with its path in `where`. If all are fair, accept with no finding.

Finish with ONE line, and nothing after it:
VERDICT: {"accepted":true or false,"findings":[{"severity":"blocking","where":"path","text":"…"}]}
